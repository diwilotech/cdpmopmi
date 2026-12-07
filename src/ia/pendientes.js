// Pendientes de la PMO para la IA proactiva (botón «IA Diwilo» → «Lo de hoy»). Los pide el módulo central de IA por ctx.propias.pendientes()
// (src/lib/central.js). Sin IA: son las alertas calculadas del portafolio. Cada uno: { id, nivel, icono, texto, ruta, pregunta }.
import { all } from '../lib/crud.js';
import { indicadores, alertas } from '../lib/pmo.js';

export async function pendientesDe(c, activos) {
  if (!activos.has('proyectos')) return [];
  try {
    const proys = await all(c.env, 'SELECT id, codigo, nombre, estado, fecha_fin FROM pm_proyectos WHERE business_id = ?', c.businessId);
    const al = alertas(proys, await indicadores(c.env, c.businessId));
    return al.slice(0, 8).map((a, i) => ({ id: `pmo-${i}`, nivel: a.nivel === 'urgente' ? 'mala' : 'aviso', icono: a.icono, texto: a.texto, ruta: a.ruta, pregunta: `¿Qué hago con esto? ${a.texto}` }));
  } catch (e) { console.error('pendientes', e.message); return []; }
}
