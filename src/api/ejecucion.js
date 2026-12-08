// 3. Ejecución: tareas (kanban), equipos, entregables de la metodología (con su documento) y calidad (criterios y revisión).
//   CRUD /api/ejecucion/tareas · recursos · entregables (?f_proyecto_id=)
//   POST /api/ejecucion/entregables/:id/archivo?nombre=   sube el documento (foto o PDF, 10 MB) · GET …/archivo lo abre · DELETE lo quita
//   POST /api/ejecucion/entregables/:id/calidad           { calidad: cumple|no_cumple|sin_revisar, nota } revisión de calidad
//   GET  /api/ejecucion/tablero?proyecto=                 tareas por estado, entregables por fase y calidad, vencidos
import { json, readJson, HttpError } from '../lib/http.js';
import { crud, all, one, today } from '../lib/crud.js';
import { guardarArchivo, servirArchivo, borrarArchivo } from '../lib/archivos.js';
import { hija, exigirEditar, historial, FASES } from '../lib/pmo.js';
import { TAREAS, RECURSOS } from './planificacion.js';

const MOD = 'ejecucion';
const ESTADOS_ENT = ['pendiente', 'en_curso', 'en_revision', 'aprobado', 'rechazado', 'no_aplica'];

export const ENTITIES = {
  tareas: TAREAS,
  recursos: RECURSOS,
  entregables: hija({ table: 'pm_entregables', label: 'el entregable', title: 'nombre', icono: 'bi-file-earmark-check', search: ['nombre', 'responsable', 'descripcion'],
    order: "proyecto_id, CASE fase WHEN 'inicio' THEN 1 WHEN 'planificacion' THEN 2 WHEN 'ejecucion' THEN 3 WHEN 'control' THEN 4 ELSE 5 END, id",
    fields: { proyecto_id: 'int!', fase: FASES, nombre: 'text!', descripcion: 'long', responsable: 'text', fecha_compromiso: 'date', estado: ESTADOS_ENT, criterios: 'long' },
    // Aprobar un entregable exige que la revisión de calidad diga «cumple» cuando tiene criterios
    beforeUpdate: (c, row, before) => {
      if (row.estado === 'aprobado' && (row.criterios ?? before.criterios) && before.calidad !== 'cumple') throw new HttpError(400, 'Antes de aprobarlo, haz la revisión de calidad contra sus criterios de aceptación');
    },
    afterDelete: async (c, b) => borrarArchivo(c.env, b.archivo_key) }),
};

const entregable = async (c) => {
  const e = await one(c.env, 'SELECT * FROM pm_entregables WHERE id = ? AND business_id = ?', Number(c.params.id) || 0, c.businessId);
  if (!e) throw new HttpError(404, 'Entregable no encontrado');
  return e;
};

export function routes(r) {
  crud(r, { base: '/api/ejecucion', modulo: MOD, entities: ENTITIES });

  r.post('/api/ejecucion/entregables/:id/archivo', `tenant:${MOD}`, async (c) => {
    const e = await entregable(c);
    await exigirEditar(c, e.proyecto_id);
    const f = await guardarArchivo(c, `entregables/${e.proyecto_id}`, { max: 10 * 1024 * 1024 });
    await c.env.DB.prepare('UPDATE pm_entregables SET archivo_key = ?, archivo_nombre = ?, archivo_mime = ?, estado = CASE WHEN estado = \'pendiente\' THEN \'en_revision\' ELSE estado END, updated_at = ? WHERE id = ? AND business_id = ?')
      .bind(f.key, f.nombre, f.mime, Date.now(), e.id, c.businessId).run();
    await borrarArchivo(c.env, e.archivo_key);
    await historial(c, e.proyecto_id, `Subió el documento de «${e.nombre}»`, 'bi-paperclip');
    return json({ ok: true, nombre: f.nombre });
  });
  r.get('/api/ejecucion/entregables/:id/archivo', `tenant:${MOD}`, async (c) => { const e = await entregable(c); return servirArchivo(c, { key: e.archivo_key, mime: e.archivo_mime, nombre: e.archivo_nombre }); });
  r.delete('/api/ejecucion/entregables/:id/archivo', `tenant:${MOD}`, async (c) => {
    const e = await entregable(c);
    await exigirEditar(c, e.proyecto_id);
    await c.env.DB.prepare('UPDATE pm_entregables SET archivo_key = NULL, archivo_nombre = NULL, archivo_mime = NULL, updated_at = ? WHERE id = ? AND business_id = ?').bind(Date.now(), e.id, c.businessId).run();
    await borrarArchivo(c.env, e.archivo_key);
    await historial(c, e.proyecto_id, `Quitó el documento de «${e.nombre}»`, 'bi-paperclip');
    return json({ ok: true });
  });
  r.post('/api/ejecucion/entregables/:id/calidad', `tenant:${MOD}`, async (c) => {
    const e = await entregable(c);
    await exigirEditar(c, e.proyecto_id);
    const b = await readJson(c.req);
    if (!['cumple', 'no_cumple', 'sin_revisar'].includes(b.calidad)) throw new HttpError(400, 'Resultado de calidad no válido');
    const nota = String(b.nota || '').trim().slice(0, 2000) || null;
    if (b.calidad === 'no_cumple' && !nota) throw new HttpError(400, 'Explica qué no cumple');
    const estado = b.calidad === 'cumple' ? (b.aprobar ? 'aprobado' : e.estado) : b.calidad === 'no_cumple' ? 'rechazado' : e.estado;
    await c.env.DB.prepare('UPDATE pm_entregables SET calidad = ?, calidad_nota = ?, revisado_por = ?, revisado_en = ?, estado = ?, updated_at = ? WHERE id = ? AND business_id = ?')
      .bind(b.calidad, nota, c.session.name || c.session.email, today(), estado, Date.now(), e.id, c.businessId).run();
    await historial(c, e.proyecto_id, `Calidad de «${e.nombre}»: ${b.calidad.replace('_', ' ')}${estado !== e.estado ? ` → ${estado}` : ''}`, 'bi-patch-check');
    return json({ ok: true, estado });
  });

  // Resumen para el análisis de Ejecución: equipo (PM, internos, externos y proveedores con sus fechas) y entregables/calidad por proyecto
  r.get('/api/ejecucion/resumen', `tenant:${MOD}`, async (c) => {
    const B = c.businessId;
    const [pms, recursos, ents] = await Promise.all([
      all(c.env, "SELECT x.proyecto_id, u.id user_id, COALESCE(NULLIF(u.name, ''), u.email) nombre, (SELECT iniciales FROM pm_miembros mm WHERE mm.business_id = x.business_id AND mm.user_id = u.id) iniciales, u.email correo, p.fecha_inicio desde, p.fecha_fin hasta FROM pm_proyecto_pms x JOIN users u ON u.id = x.user_id JOIN pm_proyectos p ON p.id = x.proyecto_id AND p.business_id = x.business_id WHERE x.business_id = ?", B),
      all(c.env, 'SELECT r.proyecto_id, r.nombre, r.rol, r.tipo, r.correo, r.dedicacion, COALESCE(r.desde, p.fecha_inicio) desde, COALESCE(r.hasta, p.fecha_fin) hasta FROM pm_recursos r JOIN pm_proyectos p ON p.id = r.proyecto_id AND p.business_id = r.business_id WHERE r.business_id = ?', B),
      all(c.env, "SELECT proyecto_id, fase, estado, calidad, COUNT(*) n FROM pm_entregables WHERE business_id = ? AND estado <> 'no_aplica' GROUP BY proyecto_id, fase, estado, calidad", B),
    ]);
    return json({ equipo: [...pms.map((x) => ({ ...x, tipo: 'pm', rol: 'PM', dedicacion: null })), ...recursos], entregables: ents });
  });

  r.get('/api/ejecucion/tablero', `tenant:${MOD}`, async (c) => {
    const pid = Number(c.url.searchParams.get('proyecto')) || null;
    const w = pid ? ' AND proyecto_id = ?' : '', a = pid ? [c.businessId, pid] : [c.businessId];
    const hoy = today();
    const [tareas, ents, venc, prox] = await Promise.all([
      all(c.env, `SELECT estado, COUNT(*) n FROM pm_tareas WHERE business_id = ?${w} GROUP BY estado`, ...a),
      all(c.env, `SELECT fase, estado, calidad, COUNT(*) n FROM pm_entregables WHERE business_id = ?${w} GROUP BY fase, estado, calidad`, ...a),
      all(c.env, `SELECT t.id, t.nombre, t.fin, t.responsable, p.codigo FROM pm_tareas t JOIN pm_proyectos p ON p.id = t.proyecto_id AND p.business_id = t.business_id WHERE t.business_id = ?${pid ? ' AND t.proyecto_id = ?' : ''} AND t.fin < ? AND t.estado <> 'hecha' ORDER BY t.fin LIMIT 30`, ...a, hoy),
      all(c.env, `SELECT t.id, t.nombre, t.fin, t.responsable, t.hito, p.codigo FROM pm_tareas t JOIN pm_proyectos p ON p.id = t.proyecto_id AND p.business_id = t.business_id WHERE t.business_id = ?${pid ? ' AND t.proyecto_id = ?' : ''} AND t.fin >= ? AND t.estado <> 'hecha' ORDER BY t.fin LIMIT 10`, ...a, hoy),
    ]);
    return json({ tareas, entregables: ents, vencidas: venc, proximas: prox });
  });
}
