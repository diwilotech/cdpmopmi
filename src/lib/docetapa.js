// Documento de una etapa creado en la app (editor tipo notas): pm_documentos + su fila en el método (pm_metodo, tipo NOTA).
// Parte de la plantilla que elija la PMO, o de la plantilla de la PMO con el mismo nombre, o del formato de la etapa (formatos-etapa.js).
import { HttpError } from './http.js';
import { one } from './crud.js';
import { historial } from './pmo.js';
import { aBloques } from './documentos-pmi.js';
import { formatoDe } from './formatos-etapa.js';

export const FASE_DE = { ideacion: 'inicio', factibilidad: 'planificacion', desarrollo: 'ejecucion', cierre: 'cierre', cambios: 'control' };
export const CARPETA_DE = { ideacion: 'Ideación', factibilidad: 'Factibilidad', desarrollo: 'Desarrollo', cierre: 'Cierre', cambios: 'Control de cambios' };
const quien = (c) => c.session?.name || c.session?.email || (c.origin === 'mcp' ? 'IA' : null);

// datos: { Proyecto, Etapa, Fecha, Hora, Lugar, Asistentes: [..], Temas: [..] } para llenar los [corchetes] del formato
function llenar(md, datos) {
  let s = md;
  for (const [k, v] of Object.entries(datos)) {
    if (v == null || v === '') continue;
    const val = k === 'Asistentes' ? v.map((n) => `| ${n} | [ ] | [ ] | Sí |`).join('\n') : k === 'Temas' ? v.map((t, i) => `${i + 1}. ${t}`).join('\n') : String(v);
    s = s.split(`[${k}]`).join(val);
  }
  return s.replace(/^\[Asistentes\]$/m, '| [Nombre] | [Rol] | [Área] | Sí |').replace(/^\[Temas\]$/m, '1. [ ]');
}

export async function crearDocEtapa(c, { proyectoId, linea, nombre, titulo = null, plantillaId = null, datos = {} }) {
  if (!FASE_DE[linea]) throw new HttpError(400, 'Etapa no válida');
  nombre = String(nombre || '').trim().slice(0, 200);
  if (!nombre) throw new HttpError(400, 'Escribe el nombre del documento');
  const p = await one(c.env, 'SELECT id, nombre, codigo FROM pm_proyectos WHERE id = ? AND business_id = ?', proyectoId, c.businessId);
  if (!p) throw new HttpError(404, 'Proyecto no encontrado');
  const base = { Proyecto: p.nombre, Etapa: CARPETA_DE[linea], ...datos };
  let pl = plantillaId ? await one(c.env, 'SELECT * FROM pm_documentos WHERE id = ? AND business_id = ? AND plantilla = 1', Number(plantillaId) || 0, c.businessId) : null;
  if (plantillaId && !pl) throw new HttpError(404, 'Plantilla no encontrada');
  pl ||= await one(c.env, "SELECT * FROM pm_documentos WHERE business_id = ? AND plantilla = 1 AND estado <> 'obsoleto' AND LOWER(titulo) = LOWER(?) ORDER BY id DESC LIMIT 1", c.businessId, nombre);
  const formato = !pl ? formatoDe(linea, nombre) : null;
  const bloques = pl ? String(pl.bloques || '[]').split('[Proyecto]').join(p.nombre.replace(/"/g, '\\"')) : JSON.stringify(formato ? aBloques(llenar(formato.md, base)) : []);
  const t = Date.now(), autor = quien(c);
  const d = await c.env.DB.prepare(`INSERT INTO pm_documentos (business_id, proyecto_id, carpeta, fase, titulo, descripcion, bloques, estado, plantilla, origen_id, version, creado_por, autor, actualizado_por, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,'borrador',0,?,1,?,?,?,?,?)`).bind(c.businessId, p.id, CARPETA_DE[linea], FASE_DE[linea], String(titulo || nombre).slice(0, 200), pl?.descripcion || null, bloques, pl?.id || null, c.session?.user_id || null, autor, autor, t, t).run();
  const docId = d.meta.last_row_id;
  const m = await c.env.DB.prepare("INSERT INTO pm_metodo (business_id, proyecto_id, linea, tipo, nombre, calificacion, documento_id, creado_por, autor, created_at, updated_at) VALUES (?,?,?,'NOTA',?,0,?,?,?,?,?)")
    .bind(c.businessId, p.id, linea, nombre, docId, c.session?.user_id || null, autor, t, t).run();
  await historial(c, p.id, `Creó en la app el documento «${titulo || nombre}» (${CARPETA_DE[linea]})${formato ? ' con el formato de la PMO' : pl ? ' desde una plantilla' : ''}`, 'bi-journal-plus');
  return { id: m.meta.last_row_id, documento_id: docId, formato: !!(formato || pl) };
}
