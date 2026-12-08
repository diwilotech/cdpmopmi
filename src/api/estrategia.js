// 1. Dirección: objetivos estratégicos → portafolios (las plataformas/empresas, pm_catalogos tipo plataforma con objetivo_id)
//    → proyectos repartidos por estrategia (Transformar · Fortalecer · Crecer) y tipo de inversión; priorización.
//    pm_portafolios (portafolios/programas libres) sigue en la API pero ya no se muestra.
//   CRUD /api/estrategia/objetivos · /api/estrategia/portafolios (crear y editar: propietario o admin)
//   GET  /api/estrategia/tablero            objetivos con sus proyectos, portafolios con presupuesto, ranking de priorización
//   PUT  /api/estrategia/priorizar/:id      { puntajes: { criterio_id: 0..5 } } → puntaje ponderado del proyecto
import { json, readJson, HttpError } from '../lib/http.js';
import { crud, all, one } from '../lib/crud.js';
import { audit } from '../lib/audit.js';
import { ACTIVOS, parse, prioridad, indicadores, historial, asegurarCatalogo, puntajesAuto, autoDe } from '../lib/pmo.js';

const MOD = 'estrategia';

export const ENTITIES = {
  objetivos: { table: 'pm_objetivos', label: 'el objetivo estratégico', title: 'nombre', search: ['nombre', 'indicador', 'responsable'], order: "estado = 'activo' DESC, nombre", crear: 'manager',
    fields: { nombre: 'text!', descripcion: 'long', perspectiva: ['financiera', 'clientes', 'procesos', 'aprendizaje', 'sostenibilidad'], indicador: 'text', meta: 'text', periodo: 'text',
      avance: 'int', estado: ['activo', 'logrado', 'pausado', 'descartado'], responsable: 'text' },
    beforeCreate: (c, row) => { if (row.avance != null && (row.avance < 0 || row.avance > 100)) throw new HttpError(400, 'El avance va de 0 a 100'); },
    beforeUpdate: (c, row) => { if (row.avance != null && (row.avance < 0 || row.avance > 100)) throw new HttpError(400, 'El avance va de 0 a 100'); },
    beforeDelete: async (c, b) => { await c.env.DB.prepare('UPDATE pm_proyectos SET objetivo_id = NULL WHERE business_id = ? AND objetivo_id = ?').bind(c.businessId, b.id).run(); await c.env.DB.prepare('UPDATE pm_portafolios SET objetivo_id = NULL WHERE business_id = ? AND objetivo_id = ?').bind(c.businessId, b.id).run(); } },
  portafolios: { table: 'pm_portafolios', label: 'el portafolio o programa', title: 'nombre', search: ['nombre', 'responsable'], order: "tipo, nombre", crear: 'manager',
    refs: { padre_id: 'pm_portafolios', objetivo_id: 'pm_objetivos' },
    fields: { tipo: ['portafolio', 'programa'], padre_id: 'int', objetivo_id: 'int', nombre: 'text!', descripcion: 'long', responsable: 'text', presupuesto: 'money', estado: ['activo', 'cerrado'] },
    beforeUpdate: (c, row, before) => { if (row.padre_id && row.padre_id === before.id) throw new HttpError(400, 'Un programa no puede depender de sí mismo'); },
    beforeDelete: async (c, b) => { for (const col of ['portafolio_id', 'programa_id']) await c.env.DB.prepare(`UPDATE pm_proyectos SET ${col} = NULL WHERE business_id = ? AND ${col} = ?`).bind(c.businessId, b.id).run(); await c.env.DB.prepare('UPDATE pm_portafolios SET padre_id = NULL WHERE business_id = ? AND padre_id = ?').bind(c.businessId, b.id).run(); } },
};

export function routes(r) {
  crud(r, { base: '/api/estrategia', modulo: MOD, entities: ENTITIES });

  r.get('/api/estrategia/tablero', `tenant:${MOD}`, async (c) => {
    await asegurarCatalogo(c.env, c.businessId);
    const [objs, ports, proys, crit, ind] = await Promise.all([
      all(c.env, 'SELECT * FROM pm_objetivos WHERE business_id = ? ORDER BY nombre', c.businessId),
      all(c.env, 'SELECT * FROM pm_portafolios WHERE business_id = ? ORDER BY tipo, nombre', c.businessId),
      all(c.env, 'SELECT id, codigo, nombre, estado, objetivo_id, portafolio_id, programa_id, plataforma_id, tipo_inversion_id, distribucion, presupuesto, puntajes, prioridad FROM pm_proyectos WHERE business_id = ?', c.businessId),
      all(c.env, "SELECT id, tipo, nombre, detalle, color, peso, activo, objetivo_id FROM pm_catalogos WHERE business_id = ? AND tipo IN ('criterio','plataforma','tipo_inversion') ORDER BY orden, nombre", c.businessId),
      indicadores(c.env, c.businessId),
    ]);
    const I = (p) => ind.get(p.id) || {};
    // Priorización: los criterios automáticos salen de la información del proyecto; se guarda el puntaje si cambió
    const criterios = crit.filter((x) => x.tipo === 'criterio').map((x) => ({ ...x, auto: autoDe(x.nombre) })).filter((x) => x.auto); // solo los automáticos
    const AU = await puntajesAuto(c.env, c.businessId, proys, ind);
    const cambios = [];
    for (const p of proys) {
      const man = parse(p.puntajes, {}), a = AU.get(p.id), fin = { ...man }, det = {};
      for (const k of criterios) if (k.auto) { const [v, txt] = a[k.auto]; det[k.id] = txt; if (v == null) delete fin[k.id]; else fin[k.id] = v; }
      p.puntajes = fin; p.auto = det;
      const pr = prioridad(criterios, fin);
      if (pr !== p.prioridad) { p.prioridad = pr; cambios.push(c.env.DB.prepare('UPDATE pm_proyectos SET prioridad = ? WHERE id = ? AND business_id = ?').bind(pr, p.id, c.businessId)); }
    }
    if (cambios.length) await c.env.DB.batch(cambios);
    const vivos = proys.filter((p) => p.estado !== 'cancelado');
    const de = (f) => vivos.filter(f);
    const prom = (arr) => { const v = arr.map((p) => I(p).avance_real).filter((x) => x != null); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null; };
    return json({
      criterios, plataformas: crit.filter((x) => x.tipo === 'plataforma'), tipos_inversion: crit.filter((x) => x.tipo === 'tipo_inversion'),
      objetivos: objs.map((o) => { const ps = de((p) => p.objetivo_id === o.id); return { ...o, proyectos: ps.length, activos: ps.filter((p) => ACTIVOS.includes(p.estado)).length, presupuesto: ps.reduce((s, p) => s + (I(p).bac || 0), 0), avance_proyectos: prom(ps) }; }),
      portafolios: ports.map((x) => { const ps = de((p) => p.portafolio_id === x.id || p.programa_id === x.id); return { ...x, proyectos: ps.length, comprometido: ps.reduce((s, p) => s + (I(p).bac || 0), 0), ejecutado: ps.reduce((s, p) => s + (I(p).ac || 0), 0), avance_proyectos: prom(ps), salud: (() => { const v = ps.map((p) => I(p).salud).filter((y) => y != null); return v.length ? Math.round(v.reduce((s, y) => s + y, 0) / v.length) : null; })() }; }),
      ranking: vivos.map((p) => ({ id: p.id, codigo: p.codigo, nombre: p.nombre, created_at: p.created_at, fecha_inicio: p.fecha_inicio, estado: p.estado, presupuesto: I(p).bac, objetivo_id: p.objetivo_id, portafolio_id: p.portafolio_id, programa_id: p.programa_id, plataforma_id: p.plataforma_id, tipo_inversion_id: p.tipo_inversion_id, distribucion: p.distribucion, avance: I(p).avance_real ?? null, salud: I(p).salud ?? null, prioridad: p.prioridad, puntajes: p.puntajes, auto: p.auto }))
        .sort((a, b) => (b.prioridad ?? -1) - (a.prioridad ?? -1)),
      sin_objetivo: de((p) => !p.objetivo_id && p.estado !== 'cerrado').length,
    });
  });

  r.put('/api/estrategia/priorizar/:id', `manager:${MOD}`, async (c) => {
    const id = Number(c.params.id) || 0;
    const p = await one(c.env, 'SELECT id, nombre FROM pm_proyectos WHERE id = ? AND business_id = ?', id, c.businessId);
    if (!p) throw new HttpError(404, 'Proyecto no encontrado');
    const { puntajes } = await readJson(c.req);
    if (!puntajes || typeof puntajes !== 'object' || Array.isArray(puntajes)) throw new HttpError(400, 'Puntajes no válidos');
    const crit = await all(c.env, "SELECT id, nombre, peso, activo FROM pm_catalogos WHERE business_id = ? AND tipo = 'criterio'", c.businessId);
    const ids = new Set(crit.filter((x) => !autoDe(x.nombre)).map((x) => x.id)), limpio = {};
    for (const [k, v] of Object.entries(puntajes)) {
      const n = Number(v);
      if (!ids.has(Number(k))) continue;
      if (!(n >= 0 && n <= 5)) throw new HttpError(400, 'Cada puntaje va de 0 a 5');
      limpio[Number(k)] = n;
    }
    const todos = await all(c.env, 'SELECT id, estado FROM pm_proyectos WHERE business_id = ?', c.businessId);
    const a = (await puntajesAuto(c.env, c.businessId, todos, await indicadores(c.env, c.businessId))).get(id), fin = { ...limpio };
    for (const k of crit) { const au = autoDe(k.nombre); if (au && a[au][0] != null) fin[k.id] = a[au][0]; }
    const pr = prioridad(crit, fin);
    await c.env.DB.prepare('UPDATE pm_proyectos SET puntajes = ?, prioridad = ?, updated_at = ? WHERE id = ? AND business_id = ?').bind(JSON.stringify(limpio), pr, Date.now(), id, c.businessId).run();
    await historial(c, id, `Priorización: ${pr ?? '—'} puntos`, 'bi-sort-down');
    await audit(c, `Priorizó «${p.nombre}»`, { modulo: MOD });
    return json({ ok: true, prioridad: pr });
  });
}
