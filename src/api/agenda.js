// Agenda de la PMO: reuniones, presentaciones ante la PMO y plazos, de cada proyecto (por etapa) o generales de la PMO.
//   CRUD /api/agenda/reuniones (?f_proyecto_id=&f_etapa=)   del proyecto: sus PM, el propietario o un admin · generales: la dirección de la PMO
//   GET  /api/agenda/eventos?desde=&hasta=                  calendario: reuniones, presentaciones, plazos, hitos del cronograma y fin de los proyectos
//   POST /api/agenda/reuniones/:id/acta                     crea el acta de la reunión con el formato de la PMO y la deja en la etapa (cuenta para su aprobación)
// Usa los permisos del módulo «proyectos» (la página Agenda es el módulo «agenda» del menú).
import { json, HttpError } from '../lib/http.js';
import { crud, all, one } from '../lib/crud.js';
import { audit } from '../lib/audit.js';
import { exigirEditar, exigirAprobar, historial } from '../lib/pmo.js';
import { crearDocEtapa } from '../lib/docetapa.js';

const MOD = 'proyectos';
const ETAPAS = ['ideacion', 'factibilidad', 'desarrollo', 'cierre'];
export const TIPOS_REUNION = { reunion: 'Reunión', presentacion: 'Presentación ante la PMO', plazo: 'Plazo de entrega' };
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const quien = (c) => c.session?.name || c.session?.email || (c.origin === 'mcp' ? 'IA' : null);

async function permiso(c, proyectoId) {
  if (proyectoId) await exigirEditar(c, proyectoId);
  else await exigirAprobar(c, 'reuniones generales de la PMO');
}
function validar(row) {
  if ('etapa' in row) { row.etapa = row.etapa || null; if (row.etapa && !ETAPAS.includes(row.etapa)) throw new HttpError(400, 'Etapa no válida'); }
  for (const k of ['hora_ini', 'hora_fin']) if (row[k] && !HORA.test(row[k])) throw new HttpError(400, 'La hora va como HH:MM');
  if (row.hora_ini && row.hora_fin && row.hora_fin < row.hora_ini) throw new HttpError(400, 'La hora de fin es antes que la de inicio');
}

export const ENTITIES = {
  reuniones: { table: 'pm_reuniones', label: 'la reunión', title: 'titulo', search: ['titulo', 'lugar', 'participantes', 'temas'], order: 'fecha DESC, hora_ini', crear: 'tenant', borrar: 'tenant',
    refs: { proyecto_id: 'pm_proyectos' },
    fields: { proyecto_id: 'int', etapa: 'text', tipo: Object.keys(TIPOS_REUNION), titulo: 'text!', fecha: 'date!', hora_ini: 'text', hora_fin: 'text', lugar: 'text', enlace: 'url', participantes: 'long', temas: 'long', estado: ['programada', 'realizada', 'cancelada'] },
    async beforeCreate(c, row) { await permiso(c, row.proyecto_id); validar(row); Object.assign(row, { creado_por: c.session?.user_id || null, autor: quien(c) }); },
    async beforeUpdate(c, row, before) { await permiso(c, before.proyecto_id); if (row.proyecto_id && row.proyecto_id !== before.proyecto_id) await exigirEditar(c, row.proyecto_id); validar(row); },
    async beforeDelete(c, before) { await permiso(c, before.proyecto_id); },
    async afterCreate(c, id, row) { if (row.proyecto_id) await historial(c, row.proyecto_id, `Programó ${TIPOS_REUNION[row.tipo].toLowerCase()} «${row.titulo}» para el ${row.fecha}${row.hora_ini ? ` a las ${row.hora_ini}` : ''}`, 'bi-calendar-event'); },
    async decorate(c, rows) {
      const ids = [...new Set(rows.map((r) => r.proyecto_id).filter(Boolean))];
      const P = new Map(ids.length ? (await all(c.env, `SELECT id, codigo, nombre FROM pm_proyectos WHERE business_id = ? AND id IN (${ids.map(() => '?').join(',')})`, c.businessId, ...ids)).map((p) => [p.id, p]) : []);
      const M = new Map();
      const mids = rows.map((r) => r.metodo_id).filter(Boolean);
      if (mids.length) for (const m of await all(c.env, `SELECT id, documento_id, calificacion FROM pm_metodo WHERE business_id = ? AND id IN (${mids.map(() => '?').join(',')})`, c.businessId, ...mids)) M.set(m.id, m);
      return rows.map((r) => ({ ...r, proyecto: P.get(r.proyecto_id) || null, acta: M.get(r.metodo_id) || null }));
    } },
};

export function routes(r) {
  crud(r, { base: '/api/agenda', modulo: MOD, entities: ENTITIES });

  r.get('/api/agenda/eventos', `tenant:${MOD}`, async (c) => {
    const q = c.url.searchParams, D = /^\d{4}-\d{2}-\d{2}$/;
    const desde = D.test(q.get('desde') || '') ? q.get('desde') : '0000-01-01', hasta = D.test(q.get('hasta') || '') ? q.get('hasta') : '9999-12-31';
    const B = c.businessId;
    const [reu, hitos, fines] = await Promise.all([
      all(c.env, 'SELECT r.*, p.codigo, p.nombre proyecto FROM pm_reuniones r LEFT JOIN pm_proyectos p ON p.id = r.proyecto_id AND p.business_id = r.business_id WHERE r.business_id = ? AND r.fecha BETWEEN ? AND ? ORDER BY r.fecha, r.hora_ini', B, desde, hasta),
      all(c.env, "SELECT t.id, t.nombre, t.fin, t.avance, p.id pid, p.codigo, p.nombre proyecto FROM pm_tareas t JOIN pm_proyectos p ON p.id = t.proyecto_id AND p.business_id = t.business_id WHERE t.business_id = ? AND t.hito = 1 AND t.fin BETWEEN ? AND ? AND p.estado NOT IN ('cancelado','cerrado')", B, desde, hasta),
      all(c.env, "SELECT id, codigo, nombre, fecha_fin FROM pm_proyectos WHERE business_id = ? AND fecha_fin BETWEEN ? AND ? AND estado NOT IN ('cancelado','cerrado')", B, desde, hasta),
    ]);
    const eventos = [
      ...reu.map((x) => ({ tipo: x.tipo, id: x.id, fecha: x.fecha, ini: x.hora_ini, fin: x.hora_fin, titulo: x.titulo, proyecto_id: x.proyecto_id, etapa: x.etapa, estado: x.estado,
        detalle: [x.proyecto ? `${x.codigo} · ${x.proyecto}` : 'PMO', x.lugar].filter(Boolean).join(' · ') })),
      ...hitos.map((x) => ({ tipo: 'hito', id: x.id, fecha: x.fin, titulo: `Hito: ${x.nombre}`, proyecto_id: x.pid, detalle: `${x.codigo} · ${x.proyecto} · ${x.avance || 0}%` })),
      ...fines.map((x) => ({ tipo: 'fin', id: x.id, fecha: x.fecha_fin, titulo: `Fin del proyecto ${x.codigo}`, proyecto_id: x.id, detalle: x.nombre })),
    ];
    return json({ eventos, tipos: TIPOS_REUNION });
  });

  r.post('/api/agenda/reuniones/:id/acta', `tenant:${MOD}`, async (c) => {
    const x = await one(c.env, 'SELECT * FROM pm_reuniones WHERE id = ? AND business_id = ?', Number(c.params.id) || 0, c.businessId);
    if (!x) throw new HttpError(404, 'Reunión no encontrada');
    if (!x.proyecto_id || !x.etapa) throw new HttpError(400, 'El acta va en una etapa: asigna la reunión a un proyecto y una etapa');
    await exigirEditar(c, x.proyecto_id);
    const ya = x.metodo_id && await one(c.env, 'SELECT id, documento_id FROM pm_metodo WHERE id = ? AND business_id = ?', x.metodo_id, c.businessId);
    if (ya) return json({ id: ya.id, documento_id: ya.documento_id, existia: true });
    const lineas = (s) => String(s || '').split(/\n|,|;/).map((t) => t.trim()).filter(Boolean);
    const res = await crearDocEtapa(c, { proyectoId: x.proyecto_id, linea: x.etapa, nombre: 'Acta de reunión', titulo: `Acta de reunión — ${x.fecha} · ${x.titulo}`,
      datos: { Fecha: x.fecha, Hora: [x.hora_ini, x.hora_fin].filter(Boolean).join(' – ') || null, Lugar: x.lugar || x.enlace || null, Asistentes: lineas(x.participantes), Temas: lineas(x.temas) } });
    await c.env.DB.prepare("UPDATE pm_reuniones SET metodo_id = ?, estado = CASE WHEN estado = 'programada' THEN 'realizada' ELSE estado END, updated_at = ? WHERE id = ?").bind(res.id, Date.now(), x.id).run();
    await audit(c, `Creó el acta de la reunión «${x.titulo}»`, { modulo: MOD });
    return json(res);
  });
}
