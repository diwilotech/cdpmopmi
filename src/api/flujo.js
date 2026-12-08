// Flujo del proyecto como en el programa original (va dentro del módulo «proyectos»):
//   CRUD /api/flujo/metodo        documentación necesaria por etapa (ideación, factibilidad, desarrollo, cierre, cambios): enlace, archivo o documento de la app, observaciones, calificación 0–100
//   POST /api/flujo/metodo/nota   { proyecto_id, linea, nombre, plantilla_id? } crea el documento en la app (editor tipo notas) y su fila en la etapa
//   GET  /api/flujo/plantillas?linea=   plantillas PMI de la fase de esa etapa
//   POST /api/flujo/metodo/:id/archivo?nombre=   sube el archivo (PDF, Office o imagen, 10 MB) · GET …/archivo lo abre
//   CRUD /api/flujo/solicitudes   solicitudes de orden interna: piden nuevo CAPEX, GCAPEX u OPEX (se deciden en la Central de aprobaciones)
//   CRUD /api/flujo/financiera    indicadores financieros: ahorro (mensual, anual, VPN, TIR, payback) o riesgo (año corrido)
//   CRUD /api/flujo/oportunidad   riesgo de oportunidad perdida (probabilidad × impacto)
//   GET  /api/flujo/costos/:proyecto_id          presupuesto vs. ejecutado por mes y tipo de inversión (CAPEX, GCAPEX, OPEX), todos los años
//   PUT  /api/flujo/costos/:proyecto_id          { mes: 'AAAA-MM', tipo, campo: presupuesto|ejecutado, valor }  edita una celda de la grilla mensual
import { json, readJson, HttpError } from '../lib/http.js';
import { crud, all, one, today } from '../lib/crud.js';
import { audit } from '../lib/audit.js';
import { guardarArchivo, servirArchivo, borrarArchivo } from '../lib/archivos.js';
import { hija, exigirEditar, historial, LINEAS } from '../lib/pmo.js';

const MOD = 'proyectos';
const TIPOS_INV = ['capex', 'gcapex', 'opex'];
const quien = (c) => c.session?.name || c.session?.email || (c.origin === 'mcp' ? 'IA' : null);
const pct = (k) => (c, row) => { if (row[k] != null && (row[k] < 0 || row[k] > 100)) throw new HttpError(400, 'Los porcentajes van de 0 a 100'); };

export const ENTITIES = {
  metodo: hija({ table: 'pm_metodo', label: 'el documento', title: 'nombre', icono: 'bi-file-earmark-text', search: ['nombre', 'observaciones'], order: 'linea, id',
    fields: { proyecto_id: 'int!', linea: LINEAS, tipo: ['DOC', 'PPT', 'XLSX', 'PDF', 'LINK', 'NOTA'], nombre: 'text!', enlace: 'url', observaciones: 'long', calificacion: 'int' },
    beforeCreate: (c, row, body) => { if (!body.linea) throw new HttpError(400, 'Falta la etapa'); pct('calificacion')(c, row); row.calificacion ??= 0; row.creado_por = c.session?.user_id; row.autor = quien(c); },
    beforeUpdate: pct('calificacion'),
    afterDelete: async (c, b) => {
      await borrarArchivo(c.env, b.archivo_key);
      if (b.documento_id) await c.env.DB.prepare('DELETE FROM pm_documentos WHERE id = ? AND business_id = ? AND proyecto_id = ?').bind(b.documento_id, c.businessId, b.proyecto_id).run();
    } }),
  solicitudes: hija({ table: 'pm_solicitudes_oi', label: 'la solicitud de orden interna', title: 'comentario', icono: 'bi-cash-coin', search: ['autor', 'comentario'], order: 'id DESC',
    fields: { proyecto_id: 'int!', fecha: 'date', capex: 'money', gcapex: 'money', opex: 'money', comentario: 'long' },
    beforeCreate(c, row) {
      row.fecha ||= today(); row.autor = quien(c); row.creado_por = c.session?.user_id; row.estado = 'pendiente';
      for (const k of TIPOS_INV) row[k] ??= 0;
      if (!(row.capex + row.gcapex + row.opex > 0)) throw new HttpError(400, 'Indica cuánto CAPEX, GCAPEX u OPEX se pide');
    },
    beforeUpdate(c, row, before) { if (before.estado !== 'pendiente') throw new HttpError(400, 'La solicitud ya se decidió: no se cambia'); },
    beforeDelete(c, before) { if (before.estado === 'aprobada') throw new HttpError(400, 'Una solicitud aprobada no se borra'); } }),
  financiera: hija({ table: 'pm_financiera', label: 'el indicador financiero', title: 'fecha', icono: 'bi-graph-up-arrow', search: ['comentario'], order: 'fecha DESC, id DESC',
    fields: { proyecto_id: 'int!', fecha: 'date', ahorro_mensual: 'money', periodo_meses: 'int', inversion: 'money', tasa: 'num', comentario: 'long' },
    async beforeCreate(c, row) { row.fecha ||= today(); row.tipo = 'ahorro'; await evaluar(c, row, {}); row.creado_por = c.session?.user_id; },
    async beforeUpdate(c, row, before) { await evaluar(c, row, before); } }),
  oportunidad: hija({ table: 'pm_oportunidad', label: 'el riesgo de oportunidad perdida', title: 'categoria', icono: 'bi-exclamation-diamond', search: ['categoria', 'impacto_detallado'], order: 'id DESC',
    fields: { proyecto_id: 'int!', fecha: 'date', categoria: 'text', probabilidad: 'int', impacto: 'int', impacto_detallado: 'long' },
    beforeCreate(c, row) { row.fecha ||= today(); nivel(row, {}); },
    beforeUpdate(c, row, before) { nivel(row, before); } }),
};
// Evaluación por periodo: ahorro mensual A durante n meses contra la inversión I, descontado a la tasa anual (mensualizada).
//   VPN = −I + Σ A/(1+r)^m · TIR = la tasa mensual que deja el VPN en 0, expresada anual · Payback = I/A meses
export function calcularEvaluacion({ ahorro_mensual: A, periodo_meses: n, inversion: I, tasa }) {
  const r = Math.pow(1 + (tasa || 0) / 100, 1 / 12) - 1;
  const vp = (x) => (x === 0 ? A * n : (A * (1 - Math.pow(1 + x, -n))) / x);
  const vpn = Math.round(vp(r) - I);
  let tir = null;
  if (I > 0 && A > 0) {
    let lo = -0.99, hi = 10;
    if (vp(lo) - I > 0 && vp(hi) - I < 0) { for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (vp(mid) - I > 0) lo = mid; else hi = mid; } tir = Math.round((Math.pow(1 + lo, 12) - 1) * 1000) / 10; }
  }
  return { ahorro_total: Math.round(A * n), vpn, tir, payback_meses: A > 0 ? Math.round((I / A) * 10) / 10 : null };
}
async function evaluar(c, row, before) {
  const v = { ...before, ...row };
  if (!(v.ahorro_mensual > 0)) throw new HttpError(400, 'Escribe el ahorro mensual');
  if (!(v.periodo_meses >= 1 && v.periodo_meses <= 240)) throw new HttpError(400, 'El periodo va de 1 a 240 meses');
  if (v.tasa != null && (v.tasa < 0 || v.tasa > 100)) throw new HttpError(400, 'La tasa de descuento va de 0 a 100 %');
  if (v.tasa == null) row.tasa = v.tasa = 12;
  if (v.inversion == null) {
    const p = await one(c.env, 'SELECT presupuesto FROM pm_proyectos WHERE id = ? AND business_id = ?', v.proyecto_id, c.businessId);
    row.inversion = v.inversion = p?.presupuesto || 0;
  }
  const e = calcularEvaluacion(v);
  Object.assign(row, e, { ahorro_anual: null, payback: null, riesgo_anio: null });
}
function nivel(row, before) {
  for (const k of ['probabilidad', 'impacto']) if (row[k] != null && (row[k] < 0 || row[k] > 100)) throw new HttpError(400, 'Probabilidad e impacto van de 0 a 100 %');
  const p = row.probabilidad ?? before.probabilidad, i = row.impacto ?? before.impacto;
  if (p != null && i != null) row.nivel = Math.round((p * i) / 100);
}

export function routes(r) {
  crud(r, { base: '/api/flujo', modulo: MOD, entities: ENTITIES });

  const doc = async (c) => {
    const d = await one(c.env, 'SELECT * FROM pm_metodo WHERE id = ? AND business_id = ?', Number(c.params.id) || 0, c.businessId);
    if (!d) throw new HttpError(404, 'Documento no encontrado');
    return d;
  };
  // Documento creado en la app para una etapa: copia la plantilla (si se elige) y lo enlaza a la fila del método
  const FASE_DE = { ideacion: 'inicio', factibilidad: 'planificacion', desarrollo: 'ejecucion', cierre: 'cierre', cambios: 'control' };
  const CARPETA_DE = { ideacion: 'Ideación', factibilidad: 'Factibilidad', desarrollo: 'Desarrollo', cierre: 'Cierre', cambios: 'Control de cambios' };
  r.get('/api/flujo/plantillas', `tenant:${MOD}`, async (c) => {
    const fase = FASE_DE[c.url.searchParams.get('linea')] || '';
    return json({ rows: await all(c.env, "SELECT id, titulo, carpeta, descripcion FROM pm_documentos WHERE business_id = ? AND plantilla = 1 AND estado <> 'obsoleto' AND (fase = ? OR fase IS NULL) ORDER BY fase IS NULL, titulo", c.businessId, fase) });
  });
  r.post('/api/flujo/metodo/nota', `tenant:${MOD}`, async (c) => {
    const b = await readJson(c.req);
    const pid = Number(b.proyecto_id) || 0, linea = String(b.linea || ''), nombre = String(b.nombre || '').trim().slice(0, 200);
    if (!FASE_DE[linea]) throw new HttpError(400, 'Etapa no válida');
    if (!nombre) throw new HttpError(400, 'Escribe el nombre del documento');
    await exigirEditar(c, pid);
    const pl = b.plantilla_id ? await one(c.env, 'SELECT * FROM pm_documentos WHERE id = ? AND business_id = ? AND plantilla = 1', Number(b.plantilla_id) || 0, c.businessId) : null;
    if (b.plantilla_id && !pl) throw new HttpError(404, 'Plantilla no encontrada');
    const t = Date.now(), autor = quien(c);
    const d = await c.env.DB.prepare(`INSERT INTO pm_documentos (business_id, proyecto_id, carpeta, fase, titulo, descripcion, bloques, estado, plantilla, origen_id, version, creado_por, autor, actualizado_por, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,'borrador',0,?,1,?,?,?,?,?)`).bind(c.businessId, pid, CARPETA_DE[linea], FASE_DE[linea], nombre, pl?.descripcion || null, pl?.bloques || '[]', pl?.id || null, c.session?.user_id || null, autor, autor, t, t).run();
    const docId = d.meta.last_row_id;
    const m = await c.env.DB.prepare(`INSERT INTO pm_metodo (business_id, proyecto_id, linea, tipo, nombre, calificacion, documento_id, creado_por, autor, created_at, updated_at) VALUES (?,?,?,'NOTA',?,0,?,?,?,?,?)`)
      .bind(c.businessId, pid, linea, nombre, docId, c.session?.user_id || null, autor, t, t).run();
    await historial(c, pid, `Creó en la app el documento «${nombre}» (${CARPETA_DE[linea]})`, 'bi-journal-plus');
    await audit(c, `Creó el documento «${nombre}» en la app`, { modulo: MOD });
    return json({ id: m.meta.last_row_id, documento_id: docId });
  });
  r.post('/api/flujo/metodo/:id/archivo', `tenant:${MOD}`, async (c) => {
    const d = await doc(c);
    await exigirEditar(c, d.proyecto_id);
    const f = await guardarArchivo(c, `metodo/${d.proyecto_id}`, { max: 10 * 1024 * 1024 });
    await c.env.DB.prepare('UPDATE pm_metodo SET archivo_key = ?, archivo_nombre = ?, archivo_mime = ?, updated_at = ? WHERE id = ? AND business_id = ?').bind(f.key, f.nombre, f.mime, Date.now(), d.id, c.businessId).run();
    await borrarArchivo(c.env, d.archivo_key);
    await historial(c, d.proyecto_id, `Subió el archivo de «${d.nombre}»`, 'bi-paperclip');
    return json({ ok: true, nombre: f.nombre });
  });
  r.get('/api/flujo/metodo/:id/archivo', `tenant:${MOD}`, async (c) => { const d = await doc(c); return servirArchivo(c, { key: d.archivo_key, mime: d.archivo_mime, nombre: d.archivo_nombre }); });

  // Costos: todos los meses del proyecto por tipo de inversión (la pantalla arma la grilla del año, los gráficos y el resumen por años)
  r.get('/api/flujo/costos/:proyecto_id', `tenant:${MOD}`, async (c) => {
    const pid = Number(c.params.proyecto_id) || 0;
    if (!(await one(c.env, 'SELECT 1 FROM pm_proyectos WHERE id = ? AND business_id = ?', pid, c.businessId))) throw new HttpError(404, 'Proyecto no encontrado');
    const rows = await all(c.env, "SELECT mes, COALESCE(tipo, 'capex') tipo, SUM(presupuesto) presupuesto, SUM(ejecutado) ejecutado FROM pm_costos WHERE business_id = ? AND proyecto_id = ? GROUP BY mes, COALESCE(tipo, 'capex') ORDER BY mes", c.businessId, pid);
    const anios = [...new Set(rows.map((x) => Number(x.mes.slice(0, 4))))];
    const y = Number(today().slice(0, 4));
    if (!anios.includes(y)) anios.push(y);
    return json({ rows, anios: anios.sort((a, b) => a - b), tipos: TIPOS_INV });
  });
  r.put('/api/flujo/costos/:proyecto_id', `tenant:${MOD}`, async (c) => {
    const p = await exigirEditar(c, c.params.proyecto_id);
    const b = await readJson(c.req);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(b.mes || ''))) throw new HttpError(400, 'Mes no válido');
    if (!TIPOS_INV.includes(b.tipo)) throw new HttpError(400, 'Tipo de inversión no válido');
    if (!['presupuesto', 'ejecutado'].includes(b.campo)) throw new HttpError(400, 'Campo no válido');
    const valor = Math.round(Number(String(b.valor ?? 0).replace(/[^\d.-]/g, '')) || 0);
    if (valor < 0 || valor > 1e13) throw new HttpError(400, 'Valor no válido');
    const filas = await all(c.env, 'SELECT * FROM pm_costos WHERE business_id = ? AND proyecto_id = ? AND mes = ? AND tipo = ? ORDER BY id', c.businessId, p.id, b.mes, b.tipo);
    const t = Date.now();
    if (!filas.length) {
      await c.env.DB.prepare('INSERT INTO pm_costos (business_id, proyecto_id, mes, tipo, rubro, presupuesto, ejecutado, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(c.businessId, p.id, b.mes, b.tipo, null, b.campo === 'presupuesto' ? valor : 0, b.campo === 'ejecutado' ? valor : 0, t, t).run();
    } else {
      // La celda es el total del mes: si había varias líneas (rubros) se suman en una sola, sin perder el otro valor
      const otro = b.campo === 'presupuesto' ? 'ejecutado' : 'presupuesto';
      const totOtro = filas.reduce((s, x) => s + (x[otro] || 0), 0);
      const rubro = [...new Set(filas.map((x) => x.rubro).filter(Boolean))].join(' · ').slice(0, 300) || null;
      const stmts = [c.env.DB.prepare(`UPDATE pm_costos SET ${b.campo} = ?, ${otro} = ?, rubro = ?, updated_at = ? WHERE id = ? AND business_id = ?`).bind(valor, totOtro, rubro, t, filas[0].id, c.businessId)];
      for (const x of filas.slice(1)) stmts.push(c.env.DB.prepare('DELETE FROM pm_costos WHERE id = ? AND business_id = ?').bind(x.id, c.businessId));
      await c.env.DB.batch(stmts);
    }
    await audit(c, `Actualizó ${b.campo} ${b.tipo.toUpperCase()} de ${b.mes} en «${p.nombre}»`, { modulo: MOD });
    return json({ ok: true });
  });
}
