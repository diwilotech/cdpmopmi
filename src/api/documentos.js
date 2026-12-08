// Documentación: biblioteca de documentos tipo Notas (bloques de texto, listas, notas, imágenes, PDF, enlaces) organizada en carpetas.
// Documentos de la PMO (sin proyecto) y de cada proyecto; plantillas PMI que se copian a los proyectos; revisión y aprobación.
//   CRUD /api/documentos/documentos (?f_proyecto_id=&f_carpeta=&f_estado=&f_plantilla=)
//   POST /api/documentos/plantillas                 carga la biblioteca PMI (Oficina PMO + plantillas por fase; no repite)   (propietario o admin)
//   POST /api/documentos/aplicar/:proyecto_id       copia al proyecto las plantillas de fase que aún no tiene (PM del proyecto)
//   POST /api/documentos/documentos/:id/usar        { proyecto_id } copia un documento o plantilla a un proyecto
//   POST /api/documentos/documentos/:id/enviar      borrador → en revisión (lo aprueba la Central de aprobaciones)
//   POST /api/documentos/archivos?nombre=           sube imagen, PDF u Office (10 MB) · GET /api/documentos/archivo?k= · DELETE /api/documentos/archivo?k=
import { json, readJson, HttpError } from '../lib/http.js';
import { crud, all, one } from '../lib/crud.js';
import { audit } from '../lib/audit.js';
import { guardarArchivo, borrarArchivo } from '../lib/archivos.js';
import { exigirEditar, esManager, rolPmo, historial, parse, FASES } from '../lib/pmo.js';
import { DOCUMENTOS_PMI, CARPETAS_PMI, aBloques } from '../lib/documentos-pmi.js';

const MOD = 'documentos';
const TEXTOS = ['texto', 'titulo', 'subtitulo', 'destacado', 'lista', 'numerada'];
const TIPOS = [...TEXTOS, 'separador', 'enlace', 'video', 'archivo', 'tabla'];
const ESTADOS = ['borrador', 'en_revision', 'aprobado', 'obsoleto'];
// Los documentos de la PMO (sin proyecto) los escriben la dirección y el soporte de la PMO
const ESCRIBEN_PMO = ['director_pmo', 'gerente_portafolio', 'gerente_programa', 'analista_pmo', 'administrador_pmo'];
const quien = (c) => c.session?.name || c.session?.email || (c.origin === 'mcp' ? 'IA' : null);
const prefijo = (c) => `${c.businessId}/docs/`;

const validarFase = (row) => { if (row.fase && !FASES.includes(row.fase)) throw new HttpError(400, 'Fase no válida'); };
function bloques(c, row) {
  if (!('bloques' in row) || row.bloques == null) return;
  const lista = typeof row.bloques === 'string' ? parse(row.bloques, null) : row.bloques;
  if (!Array.isArray(lista)) throw new HttpError(400, 'El contenido del documento no es válido');
  row.bloques = JSON.stringify(lista.slice(0, 400).map((b) => {
    if (!TIPOS.includes(b?.tipo)) throw new HttpError(400, 'Tipo de bloque no válido');
    const out = { tipo: b.tipo };
    if (b.titulo) out.titulo = String(b.titulo).slice(0, 200);
    if (TEXTOS.includes(b.tipo)) out.texto = String(b.texto || '').slice(0, 20000);
    if (b.tipo === 'enlace' || b.tipo === 'video') {
      const u = String(b.url || '').trim();
      if (!/^https:\/\//i.test(u)) throw new HttpError(400, 'Los enlaces deben empezar por https://');
      out.url = u.slice(0, 800);
      if (b.nombre) out.nombre = String(b.nombre).slice(0, 200);
    }
    if (b.tipo === 'tabla') {
      const filas = Array.isArray(b.filas) ? b.filas.slice(0, 60).map((f) => (Array.isArray(f) ? f.slice(0, 12).map((x) => String(x ?? '').slice(0, 500)) : [])) : [];
      if (!filas.length) throw new HttpError(400, 'La tabla está vacía');
      Object.assign(out, { filas, encabezado: b.encabezado === 0 || b.encabezado === false ? 0 : 1 });
    }
    if (b.tipo === 'archivo') {
      const key = String(b.key || '');
      if (!key.startsWith(prefijo(c))) throw new HttpError(400, 'Archivo no válido');
      Object.assign(out, { key, nombre: String(b.nombre || 'archivo').slice(0, 200), tipoArchivo: String(b.tipoArchivo || '').slice(0, 100), size: Math.max(0, Math.round(Number(b.size) || 0)) });
      if (['izq', 'der', 'completo'].includes(b.diseno)) out.diseno = b.diseno;
      if (b.texto) out.texto = String(b.texto).slice(0, 5000);
    }
    return out;
  }));
}
async function puedeEscribir(c, proyectoId, doc) {
  if (proyectoId) { await exigirEditar(c, proyectoId); return; }
  if (esManager(c) || ESCRIBEN_PMO.includes(await rolPmo(c)) || (doc && doc.creado_por === c.session?.user_id)) return;
  throw new HttpError(403, 'Los documentos de la PMO los escriben el propietario, los administradores y la dirección o el soporte de la PMO. Los de un proyecto, sus PM.');
}
const archivosDe = (txt) => parse(txt, []).filter((b) => b.tipo === 'archivo').map((b) => b.key);

export const ENTITIES = {
  documentos: { table: 'pm_documentos', label: 'el documento', title: 'titulo', search: ['titulo', 'descripcion', 'carpeta', 'bloques'],
    order: "plantilla, CASE WHEN carpeta = 'Oficina PMO' THEN '0' ELSE carpeta END, titulo", crear: 'tenant', borrar: 'tenant',
    refs: { proyecto_id: 'pm_proyectos' },
    fields: { proyecto_id: 'int', carpeta: 'text', fase: 'text', titulo: 'text!', descripcion: 'long', bloques: 'json', plantilla: 'bool', estado: ESTADOS },
    async beforeCreate(c, row) {
      if (row.plantilla && !esManager(c)) throw new HttpError(403, 'Las plantillas las crean el propietario o un administrador');
      if (row.plantilla) row.proyecto_id = null;
      await puedeEscribir(c, row.proyecto_id);
      row.carpeta = String(row.carpeta || 'General').trim().slice(0, 80) || 'General';
      row.estado = 'borrador';
      validarFase(row);
      Object.assign(row, { creado_por: c.session?.user_id || null, autor: quien(c), actualizado_por: quien(c), version: 1 });
      bloques(c, row);
    },
    async beforeUpdate(c, row, before) {
      if ('plantilla' in row && !!row.plantilla !== !!before.plantilla && !esManager(c)) throw new HttpError(403, 'Solo el propietario o un administrador marcan plantillas');
      await puedeEscribir(c, before.proyecto_id, before);
      if (row.proyecto_id && row.proyecto_id !== before.proyecto_id) await exigirEditar(c, row.proyecto_id);
      // El estado lo cambian «Enviar a revisión» y la Central de aprobaciones; marcarlo obsoleto o volverlo a borrador sí se puede aquí
      if ('estado' in row && row.estado !== before.estado && !['obsoleto', 'borrador'].includes(row.estado)) throw new HttpError(400, 'Usa «Enviar a revisión»: la aprobación se hace en la Central de aprobaciones');
      validarFase(row);
      if ('carpeta' in row) row.carpeta = String(row.carpeta || 'General').trim().slice(0, 80) || 'General';
      bloques(c, row);
      // Editar el contenido de un documento aprobado abre una nueva versión en borrador
      const cambiaContenido = ['bloques', 'titulo'].some((k) => k in row && row[k] !== before[k]);
      if (cambiaContenido && ['aprobado', 'en_revision'].includes(before.estado)) { row.estado = 'borrador'; row.version = (before.version || 1) + 1; }
      row.actualizado_por = quien(c);
    },
    async beforeDelete(c, before) {
      if (before.plantilla && !esManager(c)) throw new HttpError(403, 'Las plantillas las borran el propietario o un administrador');
      if (!esManager(c) && before.creado_por !== c.session?.user_id) await puedeEscribir(c, before.proyecto_id, before);
    },
    async afterCreate(c, id, row) { if (row.proyecto_id) await historial(c, row.proyecto_id, `Creó el documento «${row.titulo}»`, 'bi-journal-text'); },
    async afterDelete(c, before) {
      for (const key of archivosDe(before.bloques)) {
        if (!key.startsWith(prefijo(c))) continue;
        if (await one(c.env, 'SELECT 1 FROM pm_documentos WHERE business_id = ? AND id <> ? AND bloques LIKE ?', c.businessId, before.id, `%${key}%`)) continue;   // una copia lo sigue usando
        await borrarArchivo(c.env, key);
      }
      if (before.proyecto_id) await historial(c, before.proyecto_id, `Borró el documento «${before.titulo}»`, 'bi-trash');
    },
    async decorate(c, rows) {
      if (!rows.length) return rows;
      const ps = await all(c.env, 'SELECT id, codigo, nombre FROM pm_proyectos WHERE business_id = ?', c.businessId);
      const P = new Map(ps.map((p) => [p.id, p]));
      const ed = esManager(c) ? null : new Set((await all(c.env, 'SELECT proyecto_id FROM pm_proyecto_pms WHERE business_id = ? AND user_id = ?', c.businessId, c.session?.user_id)).map((x) => x.proyecto_id));
      const pmo = esManager(c) || ESCRIBEN_PMO.includes(await rolPmo(c));
      return rows.map((d) => ({ ...d, bloques: parse(d.bloques, []), proyecto: d.proyecto_id ? P.get(d.proyecto_id) || null : null,
        editable: !c.readOnly && (d.plantilla ? esManager(c) : d.proyecto_id ? !ed || ed.has(d.proyecto_id) : pmo || d.creado_por === c.session?.user_id) }));
    } },
};

async function copiar(c, d, proyectoId) {
  const t = Date.now();
  const r = await c.env.DB.prepare(`INSERT INTO pm_documentos (business_id, proyecto_id, carpeta, fase, titulo, descripcion, bloques, estado, plantilla, origen_id, version, creado_por, autor, actualizado_por, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,'borrador',0,?,1,?,?,?,?,?)`).bind(c.businessId, proyectoId, d.carpeta, d.fase, d.titulo, d.descripcion, typeof d.bloques === 'string' ? d.bloques : JSON.stringify(d.bloques || []),
    d.id, c.session?.user_id || null, quien(c), quien(c), t, t).run();
  return r.meta.last_row_id;
}

// Carga la biblioteca PMI (la usan la ruta y el ejemplo). Devuelve cuántos documentos creó.
export async function cargarPlantillas(c) {
  const tengo = new Set((await all(c.env, "SELECT carpeta, titulo FROM pm_documentos WHERE business_id = ? AND (plantilla = 1 OR (proyecto_id IS NULL AND carpeta = 'Oficina PMO'))", c.businessId)).map((d) => `${d.carpeta}|${d.titulo}`));
  const nuevos = DOCUMENTOS_PMI.filter((d) => !tengo.has(`${d.carpeta}|${d.titulo}`));
  const t = Date.now();
  if (nuevos.length) await c.env.DB.batch(nuevos.map((d) => c.env.DB.prepare(`INSERT INTO pm_documentos (business_id, proyecto_id, carpeta, fase, titulo, descripcion, bloques, estado, plantilla, version, creado_por, autor, actualizado_por, created_at, updated_at)
    VALUES (?, NULL, ?, ?, ?, ?, ?, 'aprobado', ?, 1, ?, 'PMO', 'PMO', ?, ?)`).bind(c.businessId, d.carpeta, d.fase || null, d.titulo, d.descripcion, JSON.stringify(aBloques(d.md)), d.fase ? 1 : 0, c.session?.user_id || null, t, t)));
  // Los documentos de la Oficina PMO (sin fase) quedan como documentos aprobados de la PMO; los de fase, como plantillas para los proyectos
  return nuevos.length;
}
export async function aplicarAProyecto(c, proyectoId) {
  const plant = await all(c.env, "SELECT * FROM pm_documentos WHERE business_id = ? AND plantilla = 1 AND fase IS NOT NULL AND estado <> 'obsoleto' ORDER BY carpeta, id", c.businessId);
  const ya = new Set((await all(c.env, 'SELECT origen_id FROM pm_documentos WHERE business_id = ? AND proyecto_id = ? AND origen_id IS NOT NULL', c.businessId, proyectoId)).map((x) => x.origen_id));
  let n = 0;
  for (const d of plant) if (!ya.has(d.id)) { await copiar(c, d, proyectoId); n++; }
  return n;
}

export function routes(r) {
  crud(r, { base: '/api/documentos', modulo: MOD, entities: ENTITIES });

  r.get('/api/documentos/resumen', `tenant:${MOD}`, async (c) => {
    const [carpetas, estados, plantillas] = await Promise.all([
      all(c.env, 'SELECT carpeta, COUNT(*) n FROM pm_documentos WHERE business_id = ? AND plantilla = 0 GROUP BY carpeta', c.businessId),
      all(c.env, 'SELECT estado, COUNT(*) n FROM pm_documentos WHERE business_id = ? AND plantilla = 0 GROUP BY estado', c.businessId),
      one(c.env, 'SELECT COUNT(*) n FROM pm_documentos WHERE business_id = ? AND plantilla = 1', c.businessId),
    ]);
    return json({ carpetas, estados, plantillas: plantillas?.n || 0, carpetas_pmi: CARPETAS_PMI, puede_plantillas: esManager(c) && !c.readOnly, puede_pmo: !c.readOnly && (esManager(c) || ESCRIBEN_PMO.includes(await rolPmo(c))) });
  });
  r.post('/api/documentos/plantillas', `manager:${MOD}`, async (c) => {
    const n = await cargarPlantillas(c);
    await audit(c, `Cargó ${n} documentos de la biblioteca PMI`, { modulo: MOD });
    return json({ creados: n }, 201);
  });
  r.post('/api/documentos/aplicar/:proyecto_id', `tenant:${MOD}`, async (c) => {
    const p = await exigirEditar(c, c.params.proyecto_id);
    if (!(await one(c.env, 'SELECT 1 FROM pm_documentos WHERE business_id = ? AND plantilla = 1 LIMIT 1', c.businessId))) {
      if (!esManager(c)) throw new HttpError(400, 'Aún no hay plantillas: pide a un administrador que cargue la biblioteca PMI en Documentación');
      await cargarPlantillas(c);
    }
    const n = await aplicarAProyecto(c, p.id);
    await historial(c, p.id, `Aplicó la documentación PMI (${n} documentos en borrador)`, 'bi-journal-plus');
    return json({ creados: n }, 201);
  });
  // Aplica la documentación PMI a todos los proyectos activos (propietario o admin)
  r.post('/api/documentos/aplicar-todos', `manager:${MOD}`, async (c) => {
    await cargarPlantillas(c);
    const ps = await all(c.env, "SELECT id FROM pm_proyectos WHERE business_id = ? AND estado NOT IN ('cerrado','cancelado')", c.businessId);
    let n = 0;
    for (const p of ps) { const k = await aplicarAProyecto(c, p.id); if (k) { n += k; await historial(c, p.id, `Aplicó la documentación PMI (${k} documentos en borrador)`, 'bi-journal-plus'); } }
    await audit(c, `Aplicó la documentación PMI a ${ps.length} proyectos`, { modulo: MOD });
    return json({ proyectos: ps.length, creados: n }, 201);
  });
  const doc = async (c) => {
    const d = await one(c.env, 'SELECT * FROM pm_documentos WHERE id = ? AND business_id = ?', Number(c.params.id) || 0, c.businessId);
    if (!d) throw new HttpError(404, 'Documento no encontrado');
    return d;
  };
  r.post('/api/documentos/documentos/:id/usar', `tenant:${MOD}`, async (c) => {
    const d = await doc(c);
    const { proyecto_id } = await readJson(c.req);
    const p = await exigirEditar(c, proyecto_id);
    const id = await copiar(c, d, p.id);
    await historial(c, p.id, `Agregó el documento «${d.titulo}»`, 'bi-journal-plus');
    return json({ id }, 201);
  });
  r.post('/api/documentos/documentos/:id/enviar', `tenant:${MOD}`, async (c) => {
    const d = await doc(c);
    if (d.plantilla) throw new HttpError(400, 'Las plantillas no se envían a revisión');
    await puedeEscribir(c, d.proyecto_id, d);
    if (d.estado !== 'borrador') throw new HttpError(400, 'Solo se envía a revisión un documento en borrador');
    if (!parse(d.bloques, []).some((b) => b.tipo !== 'separador')) throw new HttpError(400, 'El documento está vacío');
    await c.env.DB.prepare("UPDATE pm_documentos SET estado = 'en_revision', updated_at = ? WHERE id = ? AND business_id = ?").bind(Date.now(), d.id, c.businessId).run();
    if (d.proyecto_id) await historial(c, d.proyecto_id, `Envió a revisión el documento «${d.titulo}»`, 'bi-send');
    return json({ ok: true });
  });

  // Archivos del documento (privados en R2)
  r.post('/api/documentos/archivos', `tenant:${MOD}`, async (c) => {
    const f = await guardarArchivo(c, 'docs', { max: 10 * 1024 * 1024 });
    const size = Number(c.req.headers.get('content-length') || 0);
    return json({ key: f.key, nombre: f.nombre, tipoArchivo: f.mime, size }, 201);
  });
  r.get('/api/documentos/archivo', `tenant:${MOD}`, async (c) => {
    const key = c.url.searchParams.get('k') || '';
    if (!key.startsWith(prefijo(c)) || key.includes('..')) throw new HttpError(404, 'No encontrado');
    const obj = c.env.FILES && await c.env.FILES.get(key);
    if (!obj) throw new HttpError(404, 'No encontrado');
    const type = obj.httpMetadata?.contentType || 'application/octet-stream';
    const inline = /^(image\/(png|jpe?g|webp)|application\/pdf)$/.test(type) && c.url.searchParams.get('dl') !== '1';
    return new Response(obj.body, { headers: { 'content-type': type, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(key.split('/').pop())}`, 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:" } });
  });
  r.delete('/api/documentos/archivo', `tenant:${MOD}`, async (c) => {
    const key = c.url.searchParams.get('k') || '';
    if (!key.startsWith(prefijo(c))) throw new HttpError(404, 'No encontrado');
    if (await one(c.env, 'SELECT 1 FROM pm_documentos WHERE business_id = ? AND bloques LIKE ?', c.businessId, `%${key}%`)) throw new HttpError(409, 'Ese archivo lo usa un documento: quítalo primero');
    await borrarArchivo(c.env, key);
    return json({ ok: true });
  });
}
