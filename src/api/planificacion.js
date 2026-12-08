// 2. Planificación: alcance (en la ficha del proyecto), tiempo (cronograma con dependencias e hitos), costos (presupuesto vs. ejecutado
// por mes, CAPEX/OPEX) y recursos (equipo con dedicación).
//   CRUD /api/planificacion/tareas · costos · recursos (?f_proyecto_id=)
//   GET  /api/planificacion/tablero?proyecto=   curva S, costos por tipo, carga de las personas (sobreasignación)
import { json, HttpError } from '../lib/http.js';
import { crud, all, one, today } from '../lib/crud.js';
import { hija } from '../lib/pmo.js';

const MOD = 'planificacion';

async function validarTarea(c, row, before = {}) {
  const ini = row.inicio ?? before.inicio, fin = row.fin ?? before.fin;
  if (ini && fin && fin < ini) throw new HttpError(400, 'La tarea no puede terminar antes de empezar');
  if (row.avance != null && (row.avance < 0 || row.avance > 100)) throw new HttpError(400, 'El avance va de 0 a 100');
  if (row.estado === 'hecha') row.avance = 100;
  else if (row.avance === 100 && !row.estado && before.estado !== 'hecha') row.estado = 'hecha';
  else if (row.avance > 0 && !row.estado && before.estado === 'pendiente') row.estado = 'en_curso';
  if (row.depende_de) {
    if (row.depende_de === before.id) throw new HttpError(400, 'Una tarea no puede depender de sí misma');
    const d = await one(c.env, 'SELECT proyecto_id FROM pm_tareas WHERE id = ? AND business_id = ?', row.depende_de, c.businessId);
    if (!d || d.proyecto_id !== (row.proyecto_id ?? before.proyecto_id)) throw new HttpError(400, 'La tarea de la que depende debe ser del mismo proyecto');
  }
}
const pct = (k) => (c, row) => { if (row[k] != null && (row[k] < 0 || row[k] > 200)) throw new HttpError(400, 'La dedicación va de 0 a 200 %'); };

export const TAREAS = hija({ table: 'pm_tareas', label: 'la tarea', title: 'nombre', icono: 'bi-list-check', search: ['nombre', 'grupo', 'responsable'], order: 'proyecto_id, orden, inicio, id',
  fields: { proyecto_id: 'int!', grupo: 'text', nombre: 'text!', descripcion: 'long', inicio: 'date', fin: 'date', avance: 'int', estado: ['pendiente', 'en_curso', 'bloqueada', 'hecha'],
    hito: 'bool', depende_de: 'int', responsable: 'text', horas_plan: 'int', horas_real: 'int', orden: 'int' },
  beforeCreate: (c, row) => validarTarea(c, row), beforeUpdate: (c, row, before) => validarTarea(c, row, before),
  beforeDelete: async (c, b) => { await c.env.DB.prepare('UPDATE pm_tareas SET depende_de = NULL WHERE business_id = ? AND depende_de = ?').bind(c.businessId, b.id).run(); } });

export const RECURSOS = hija({ table: 'pm_recursos', label: 'la persona del equipo', title: 'nombre', icono: 'bi-person-plus', search: ['nombre', 'rol', 'correo'], order: 'proyecto_id, nombre',
  fields: { proyecto_id: 'int!', nombre: 'text!', rol: 'text', tipo: ['interno', 'externo', 'proveedor'], correo: 'email', dedicacion: 'int', desde: 'date', hasta: 'date', costo_hora: 'money' },
  beforeCreate: pct('dedicacion'), beforeUpdate: pct('dedicacion') });

export const ENTITIES = {
  tareas: TAREAS,
  costos: hija({ table: 'pm_costos', label: 'la línea de costo', title: 'rubro', icono: 'bi-cash-coin', search: ['rubro', 'nota'], order: 'proyecto_id, mes, tipo',
    fields: { proyecto_id: 'int!', mes: 'month', tipo: ['capex', 'gcapex', 'opex'], rubro: 'text', presupuesto: 'money', ejecutado: 'money', nota: 'long' },
    beforeCreate: (c, row) => { if (!row.mes) throw new HttpError(400, 'Falta el mes'); } }),
  recursos: RECURSOS,
};

export function routes(r) {
  crud(r, { base: '/api/planificacion', modulo: MOD, entities: ENTITIES });
  r.get('/api/planificacion/tablero', `tenant:${MOD}`, async (c) => {
    const pid = Number(c.url.searchParams.get('proyecto')) || null;
    const w = pid ? ' AND proyecto_id = ?' : '', a = pid ? [c.businessId, pid] : [c.businessId];
    const hoy = today();
    const [meses, tipos, rec, tareas] = await Promise.all([
      all(c.env, `SELECT mes, SUM(presupuesto) p, SUM(ejecutado) e FROM pm_costos WHERE business_id = ?${w} GROUP BY mes ORDER BY mes`, ...a),
      all(c.env, `SELECT tipo, SUM(presupuesto) p, SUM(ejecutado) e FROM pm_costos WHERE business_id = ?${w} GROUP BY tipo`, ...a),
      // La carga de cada persona se mira en todo el portafolio (una persona puede estar en varios proyectos)
      all(c.env, `SELECT r.nombre, r.correo, SUM(r.dedicacion) dedicacion, COUNT(*) proyectos, GROUP_CONCAT(p.codigo, ', ') codigos FROM pm_recursos r JOIN pm_proyectos p ON p.id = r.proyecto_id AND p.business_id = r.business_id
        WHERE r.business_id = ? AND p.estado IN ('aprobado','en_ejecucion','en_pausa') AND (r.desde IS NULL OR r.desde <= ?) AND (r.hasta IS NULL OR r.hasta >= ?) GROUP BY lower(COALESCE(r.correo, r.nombre)) ORDER BY dedicacion DESC`, c.businessId, hoy, hoy),
      all(c.env, `SELECT estado, COUNT(*) n, SUM(CASE WHEN hito = 1 THEN 1 ELSE 0 END) hitos FROM pm_tareas WHERE business_id = ?${w} GROUP BY estado`, ...a),
    ]);
    let ap = 0, ae = 0;
    const mesHoy = hoy.slice(0, 7);
    return json({
      curva: meses.map((m) => ({ mes: m.mes, presupuesto: m.p, ejecutado: m.e, plan_acum: (ap += m.p), real_acum: m.mes <= mesHoy ? (ae += m.e) : null })),
      por_tipo: tipos, carga: rec.map((x) => ({ ...x, sobreasignado: x.dedicacion > 100 })), tareas,
      totales: { presupuesto: meses.reduce((s, m) => s + m.p, 0), ejecutado: meses.reduce((s, m) => s + m.e, 0) },
    });
  });
}
