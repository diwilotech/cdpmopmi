// Proyecto de ejemplo PMI: un proyecto completo y coherente para ver la metodología funcionando de punta a punta
// (cronograma con dependencias, costos, equipo, entregables, riesgos, cambios, auditoría, órdenes de ejecución en varios estados,
// documentos PMI ya diligenciados, lecciones, beneficios y evaluación financiera). Usa las MISMAS rutas de la API (interno.js),
// así respeta validaciones, permisos e historial. Solo propietario o administrador.
//   POST /api/pmo/ejemplo     crea el proyecto PRY-EJ (si ya existe, devuelve el que hay)
//   POST /api/pmo/demo        { paso: 'base' | 'proyecto' (n, ctx) | 'cierre' (ids) } PMO de demostración completa, por pasos cortos
//                             (el navegador los llama en orden: base → proyecto 0..5 → ejemplo → aplicar-todos → cierre). Solo en un negocio sin proyectos propios.
import { json, readJson, HttpError } from '../lib/http.js';
import { one, all, today, addDays } from '../lib/crud.js';
import { audit } from '../lib/audit.js';
import { llamar } from '../ia/interno.js';
import { aBloques } from '../lib/documentos-pmi.js';
import { demoBase, demoProyecto, demoCierre, PROYECTOS_DEMO } from '../lib/demo-datos.js';

const CODIGO = 'PRY-EJ';

// Documentos diligenciados del ejemplo (reemplazan el contenido de la plantilla del mismo título)
const DILIGENCIADOS = {
  'Acta de constitución del proyecto': `
# Acta de constitución — Implementación de CRM comercial
**Código:** PRY-EJ · **Sponsor:** Vicepresidencia comercial · **Gerente de proyecto:** quien carga el ejemplo · **Director PMO:** Oficina de proyectos
## Propósito y justificación
Hoy las oportunidades de venta viven en hojas de cálculo y correos: se pierde el seguimiento y no hay pronóstico confiable. Un CRM único da visibilidad del embudo y sube la tasa de cierre.
## Objetivos medibles
- Tasa de cierre de oportunidades de 18 % a 25 % en 12 meses.
- 100 % de los vendedores registrando su actividad en el CRM al tercer mes.
- Pronóstico mensual con un error menor al 10 %.
## Descripción de alto nivel y límites
Incluye configuración del CRM, integración con facturación, migración de clientes y capacitación de 40 usuarios. No incluye el portal de clientes ni el módulo de servicio postventa.
## Hitos principales
- Acta aprobada y arranque — semana 1
- Diseño aprobado — semana 5
- Migración de datos — semana 12
- Salida en vivo — semana 16
- Cierre — semana 20
## Presupuesto resumido
$300.000.000 (licencias $120M, implementador $140M, capacitación y contingencia $40M). Financiación: presupuesto de inversión del año.
## Riesgos iniciales
- Baja adopción de los vendedores.
- Calidad de los datos de clientes que se migran.
- Retraso de la integración con facturación.
## Interesados clave
- Vicepresidencia comercial — sponsor — quiere el pronóstico.
- Jefes de zona — usuarios clave — temen más carga administrativa.
- TI — soporte e integraciones.
## Criterios de éxito
Salida en vivo en la fecha, dentro del presupuesto (±5 %) y con 90 % de usuarios activos al mes de salir.
## Autoridad del gerente de proyecto
Decide el equipo, cambios menores a $5.000.000 y 5 días sin escalar. Lo demás pasa por el comité de cambios.
---
**Aprobación:** Vicepresidencia comercial · Director de la PMO`,
  'Registro de interesados': `
# Registro de interesados — Implementación de CRM comercial
## Matriz poder / interés
- **Gestionar de cerca:** Vicepresidencia comercial, Gerencia financiera.
- **Mantener satisfecho:** Gerencia general.
- **Mantener informado:** Jefes de zona, vendedores, TI.
- **Monitorear:** Auditoría interna.
## Interesados
- Vicepresidencia comercial — sponsor — pronóstico confiable — poder alto / interés alto — comité quincenal y decisiones conjuntas.
- Jefes de zona (6) — usuarios clave — que no les quite tiempo de venta — poder medio / interés alto — talleres de diseño y piloto.
- Vendedores (34) — usuarios — una app fácil en el celular — poder bajo / interés alto — demos, guías y capacitación.
- Gerencia financiera — integración con facturación — cifras que cuadren — poder alto / interés medio — revisión del diseño de integración.
- TI — soporte — seguridad y mantenimiento — poder medio / interés medio — mesa técnica semanal.`,
  'Plan de comunicaciones': `
# Plan de comunicaciones — Implementación de CRM comercial
## Matriz de comunicaciones
- **Informe de estado** — sponsor y PMO — semanal (lunes) — tablero de la app + correo — PM
- **Comité de seguimiento** — sponsor, finanzas, TI — quincenal — reunión de 45 min — PM
- **Reunión del equipo** — equipo e implementador — semanal (martes) — reunión de 30 min — PM
- **Boletín «Así va el CRM»** — vendedores y jefes de zona — quincenal — correo y WhatsApp — coordinador
- **Demo de avances** — usuarios clave — al cierre de cada iteración — sesión en vivo — implementador
## Escalamiento
1. Equipo → PM (24 h)
2. PM → sponsor y director PMO (48 h)
3. Sponsor → comité directivo
> Toda decisión del comité queda en un acta de reunión dentro de Documentación del proyecto.`,
  'Informe de estado semanal': `
# Informe de estado — CRM comercial — semana 9
## Semáforo
Tiempo **amarillo** · Costo **verde** · Alcance **verde** · Calidad **verde**
## Logros de la semana
- Configuradas las etapas del embudo y los campos de oportunidad.
- Primera prueba de la integración con facturación: 80 % de los casos pasan.
## Próximos pasos
- Terminar los casos de facturación con notas crédito.
- Preparar la limpieza de datos de clientes para la migración.
## Riesgos e incidentes
- La integración va 1 semana atrasada (riesgo alto en la matriz). Se pidió un desarrollador adicional al implementador.
## Decisiones o apoyo que se necesita
- Aprobar la orden de ejecución OE de migración de datos (está en la Central de aprobaciones).`,
  'Acta de reunión': `
# Acta de reunión — CRM comercial — comité de seguimiento
**Tipo:** comité · **Lugar:** sala de juntas y videollamada
## Asistentes
- Vicepresidencia comercial — sponsor
- Gerente de proyecto
- Gerencia financiera
- Líder de TI
## Temas tratados
1. Avance y semáforo del proyecto.
2. Atraso de la integración con facturación.
3. Solicitud de cambio: módulo de cotizaciones.
## Decisiones
- Se aprueba sumar un desarrollador por 3 semanas.
- El módulo de cotizaciones pasa por el comité de cambios con su impacto.
## Compromisos
- Enviar la solicitud de cambio con impacto — PM — viernes.
- Validar los casos de notas crédito — Gerencia financiera — próxima semana.`,
};

export function routes(r) {
  r.post('/api/pmo/demo', 'manager:proyectos', async (c) => {
    const b = await readJson(c.req);
    const api = (ruta, metodo = 'GET', body) => llamar(c, metodo, ruta, body === undefined ? {} : { body });
    const codigos = PROYECTOS_DEMO.map((x) => x.codigo);
    if (b.paso === 'base') {
      const otros = await one(c.env, `SELECT COUNT(*) n FROM pm_proyectos WHERE business_id = ? AND codigo NOT IN ('${CODIGO}', ${codigos.map(() => '?').join(',')})`, c.businessId, ...codigos);
      if (otros.n) throw new HttpError(409, 'La demo se carga solo en un negocio sin proyectos propios');
      if (await one(c.env, 'SELECT 1 FROM pm_proyectos WHERE business_id = ? AND codigo = ?', c.businessId, codigos[0])) {
        const ctx = await one(c.env, "SELECT (SELECT id FROM pm_objetivos WHERE business_id = ?1 ORDER BY id LIMIT 1) ob1, (SELECT id FROM pm_objetivos WHERE business_id = ?1 ORDER BY id LIMIT 1 OFFSET 1) ob2, (SELECT id FROM pm_portafolios WHERE business_id = ?1 AND tipo = 'portafolio' ORDER BY id LIMIT 1) pf, (SELECT id FROM pm_portafolios WHERE business_id = ?1 AND tipo = 'programa' ORDER BY id LIMIT 1) pg", c.businessId);
        return json({ ctx, total: PROYECTOS_DEMO.length, existia: true });
      }
      return json({ ctx: await demoBase(api), total: PROYECTOS_DEMO.length });
    }
    if (b.paso === 'proyecto') {
      const n = Number(b.n);
      if (!(n >= 0 && n < PROYECTOS_DEMO.length) || !b.ctx) throw new HttpError(400, 'Paso no válido');
      const ya = await one(c.env, 'SELECT id FROM pm_proyectos WHERE business_id = ? AND codigo = ?', c.businessId, PROYECTOS_DEMO[n].codigo);
      return json({ id: ya ? ya.id : await demoProyecto(api, n, b.ctx, today()) });
    }
    if (b.paso === 'cierre') {
      const ps = await all(c.env, `SELECT id, codigo, estado FROM pm_proyectos WHERE business_id = ? AND codigo IN (${codigos.map(() => '?').join(',')})`, c.businessId, ...codigos);
      const ids = codigos.map((k) => ps.find((p) => p.codigo === k)?.id);
      if (ids.some((x) => !x)) throw new HttpError(400, 'Faltan proyectos de la demo');
      if (ps.find((p) => p.codigo === codigos[5]).estado !== 'cerrado') await demoCierre(api, ids, today());
      await audit(c, 'Cargó la PMO de demostración', { modulo: 'proyectos' });
      return json({ ok: true });
    }
    throw new HttpError(400, 'Paso no válido');
  });

  r.post('/api/pmo/ejemplo', 'manager:proyectos', async (c) => {
    const ya = await one(c.env, 'SELECT id FROM pm_proyectos WHERE business_id = ? AND codigo = ?', c.businessId, CODIGO);
    if (ya) return json({ id: ya.id, existia: true });
    const L = (m, ruta, body) => llamar(c, m, ruta, body === undefined ? {} : { body });
    const hoy = today(), d = (n) => addDays(hoy, n);
    const mes = (n) => { const x = new Date(Date.parse(hoy.slice(0, 7) + '-15T12:00:00Z')); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 7); };
    const cat = await L('GET', '/api/pmo/todo');

    // Proyecto
    const p = await L('POST', '/api/proyectos/proyectos', { codigo: CODIGO, nombre: 'Ejemplo PMI · Implementación de CRM comercial', estado: 'en_ejecucion', fase: 'ejecucion',
      fecha_inicio: d(-63), fecha_fin: d(77), presupuesto: 300000000, sponsor: 'Vicepresidencia comercial', cliente: 'Área comercial',
      plataforma_id: cat.plataforma?.[0]?.id || '', tipo_inversion_id: cat.tipo_inversion?.[0]?.id || '',
      descripcion: 'Proyecto de ejemplo para ver la metodología PMI completa: cronograma con dependencias, costos, riesgos, cambios, órdenes de ejecución y documentos diligenciados.',
      objetivo_general: 'Subir la tasa de cierre de 18 % a 25 % con un CRM único para el equipo comercial.',
      objetivos_especificos: 'Registrar el 100 % de la actividad comercial · Pronóstico con error < 10 % · 90 % de usuarios activos al mes de salir',
      alcance: 'Configuración del CRM, integración con facturación, migración de clientes y capacitación de 40 usuarios.', incluye: 'Embudo de ventas, actividades, pronóstico, app móvil, integración con facturación.',
      excluye: 'Portal de clientes y servicio postventa.', supuestos: 'El implementador asigna 2 consultores de tiempo completo.', restricciones: 'Salir en vivo antes del cierre del trimestre.',
      criterios_exito: 'En fecha, ±5 % del presupuesto y 90 % de adopción.' });
    const pid = p.id;

    // Cronograma con grupos (paquetes de la EDT) y dependencias
    const T = [
      ['Inicio', 'Acta de constitución y arranque', -63, -57, 100, true, null], ['Inicio', 'Registro de interesados', -60, -55, 100, false, 0],
      ['Planificación', 'Levantamiento de requisitos', -56, -42, 100, false, 1], ['Planificación', 'Diseño funcional del CRM', -41, -30, 100, false, 2], ['Planificación', 'Diseño aprobado', -29, -29, 100, true, 3],
      ['Construcción', 'Configuración de embudo y campos', -28, -8, 90, false, 4], ['Construcción', 'Integración con facturación', -20, 6, 55, false, 4], ['Construcción', 'Limpieza y migración de clientes', 0, 20, 10, false, 6],
      ['Pruebas', 'Pruebas de usuario (UAT)', 21, 38, 0, false, 7], ['Pruebas', 'Capacitación de vendedores', 30, 45, 0, false, 5],
      ['Salida', 'Salida en vivo', 48, 48, 0, true, 8], ['Salida', 'Acompañamiento (hipercuidado)', 49, 70, 0, false, 10], ['Cierre', 'Acta de cierre y lecciones', 71, 77, 0, false, 11],
    ];
    const ids = [];
    for (const [grupo, nombre, a, b, avance, hito, dep] of T) {
      const t = await L('POST', '/api/planificacion/tareas', { proyecto_id: pid, grupo, nombre, inicio: d(a), fin: d(b), avance, hito, estado: avance >= 100 ? 'hecha' : avance > 0 ? 'en_curso' : 'pendiente',
        responsable: grupo === 'Construcción' ? 'Implementador' : grupo === 'Pruebas' ? 'Jefes de zona' : 'Gerente de proyecto', depende_de: dep == null ? '' : ids[dep] });
      ids.push(t.id);
    }
    // Costos por mes (CAPEX licencias e implementador; OPEX capacitación)
    const C = [[-2, 'capex', 'Licencias CRM (50 % anticipo)', 60000000, 60000000], [0, 'capex', 'Licencias CRM (saldo)', 60000000, 0], [-2, 'capex', 'Implementador', 25000000, 25000000], [-1, 'capex', 'Implementador', 35000000, 38000000], [0, 'capex', 'Implementador', 35000000, 15000000],
      [1, 'capex', 'Implementador', 30000000, 0], [1, 'opex', 'Capacitación', 15000000, 0], [2, 'capex', 'Implementador', 15000000, 0], [2, 'opex', 'Contingencia', 25000000, 0]];
    for (const [m, tipo, rubro, presupuesto, ejecutado] of C) await L('POST', '/api/planificacion/costos', { proyecto_id: pid, mes: mes(m), tipo, rubro, presupuesto, ejecutado });
    for (const [nombre, rol, tipo, dedicacion] of [['Gerente de proyecto', 'PM', 'interno', 60], ['Ana Gómez', 'Analista de negocio', 'interno', 100], ['Consultores CRM (2)', 'Implementador', 'proveedor', 100], ['Luis Pérez', 'Integraciones TI', 'interno', 50]])
      await L('POST', '/api/planificacion/recursos', { proyecto_id: pid, nombre, rol, tipo, dedicacion, desde: d(-63), hasta: d(77) });

    // Entregables de la metodología: inicio y planificación aprobados, ejecución en curso o en revisión
    const ents = (await L('GET', `/api/ejecucion/entregables?f_proyecto_id=${pid}`)).rows || [];
    for (const e of ents) {
      const estado = ['inicio', 'planificacion'].includes(e.fase) ? 'aprobado' : e.fase === 'ejecucion' ? 'en_curso' : 'pendiente';
      await L('PATCH', `/api/ejecucion/entregables/${e.id}`, { estado, responsable: 'Gerente de proyecto' }).catch(() => {});
    }
    const ent = await L('POST', '/api/ejecucion/entregables', { proyecto_id: pid, fase: 'ejecucion', nombre: 'Embudo de ventas configurado', responsable: 'Implementador', fecha_compromiso: d(-5), criterios: 'Las 6 etapas definidas en el diseño · Campos obligatorios por etapa · Probado con 20 oportunidades reales' });
    await L('PATCH', `/api/ejecucion/entregables/${ent.id}`, { estado: 'en_revision' });

    // Riesgos, cambios y auditoría
    for (const x of [{ descripcion: 'La integración con facturación se atrasa', categoria: 'Técnico', probabilidad: 4, impacto: 4, estrategia: 'mitigar', plan: 'Desarrollador adicional por 3 semanas', estado: 'en_tratamiento', impacto_costo: 18000000 },
      { descripcion: 'Baja adopción de los vendedores', categoria: 'Personas', probabilidad: 3, impacto: 5, estrategia: 'mitigar', plan: 'Jefes de zona como embajadores, app móvil y metas de uso', impacto_costo: 30000000 },
      { descripcion: 'Datos de clientes duplicados o incompletos', categoria: 'Datos', probabilidad: 4, impacto: 3, estrategia: 'mitigar', plan: 'Limpieza previa y reglas de duplicados' },
      { tipo: 'oportunidad', descripcion: 'Descuento por pagar licencias a 3 años', categoria: 'Financiero', probabilidad: 3, impacto: 3, estrategia: 'explotar' }])
      await L('POST', '/api/control/riesgos', { proyecto_id: pid, responsable: 'Gerente de proyecto', ...x });
    const k1 = await L('POST', '/api/control/cambios', { proyecto_id: pid, titulo: 'Desarrollador adicional para la integración', solicitado_por: 'Gerente de proyecto', impacto_dias: 5, impacto_costo: 18000000, motivo: 'Recuperar el atraso de la integración (riesgo materializándose)' });
    await L('POST', '/api/oficina/decidir', { tipo: 'cambio', id: k1.id, decision: 'aprobado', aplicar: true, nota: 'Aprobado en comité de seguimiento' });
    await L('POST', '/api/control/cambios', { proyecto_id: pid, titulo: 'Agregar módulo de cotizaciones', solicitado_por: 'Jefes de zona', impacto_dias: 15, impacto_costo: 32000000, motivo: 'Los vendedores cotizan en Excel por fuera del CRM' });
    await L('POST', '/api/control/auditorias', { proyecto_id: pid, fecha: d(-12), tipo: 'proceso', auditor: 'Analista PMO', estado: 'con_hallazgos', calificacion: 84, hallazgos: 'Dos actas de comité sin cargar en Documentación', acciones: 'Cargar las actas y enviarlas a revisión' });

    // Órdenes de ejecución en distintos estados (para ver el flujo completo y la Central de aprobaciones)
    const orden = async (body, pasos) => {
      const o = await L('POST', '/api/oficina/ordenes', { proyecto_id: pid, ...body });
      for (const [m, ruta, b] of pasos) await L(m, ruta.replace(':id', o.id), b && b.id === ':id' ? { ...b, id: o.id } : b);
      return o.id;
    };
    const sol = ['POST', '/api/oficina/ordenes/:id/solicitar'];
    await orden({ titulo: 'Licenciamiento CRM 40 usuarios', alcance: 'Compra y activación de 40 licencias por 1 año', entregables: 'Licencias activas y acceso de administración', responsable: 'Compras', fecha_inicio: d(-60), fecha_fin: d(-55), presupuesto: 120000000, prioridad: 'alta' },
      [sol, ['POST', '/api/oficina/decidir', { tipo: 'orden', id: ':id', decision: 'aprobado' }], ['POST', '/api/oficina/ordenes/:id/avanzar', { estado: 'en_ejecucion' }], ['POST', '/api/oficina/ordenes/:id/avanzar', { estado: 'completada' }]]);
    await orden({ titulo: 'Configuración e integración con facturación', alcance: 'Configurar embudo, campos y automatizaciones; integrar con facturación (clientes, facturas y pagos)', entregables: 'Embudo configurado · integración probada', responsable: 'Implementador', fecha_inicio: d(-28), fecha_fin: d(6), presupuesto: 95000000, prioridad: 'alta' },
      [sol, ['POST', '/api/oficina/decidir', { tipo: 'orden', id: ':id', decision: 'aprobado' }], ['POST', '/api/oficina/ordenes/:id/avanzar', { estado: 'en_ejecucion' }]]);
    await orden({ titulo: 'Limpieza y migración de clientes', alcance: 'Depurar duplicados, completar datos clave y cargar 12.000 clientes con su historial de 2 años', entregables: 'Base de clientes migrada con informe de calidad', responsable: 'Ana Gómez', fecha_inicio: d(0), fecha_fin: d(20), presupuesto: 22000000, prioridad: 'media' }, [sol]);
    await orden({ titulo: 'Capacitación de vendedores', alcance: '6 talleres por zona, guía visual y video corto', entregables: 'Asistencia y evaluación de los 40 usuarios', responsable: 'Jefes de zona', fecha_inicio: d(30), fecha_fin: d(45), presupuesto: 15000000, prioridad: 'media' }, []);

    // Documentación: plantillas PMI copiadas al proyecto; las principales ya diligenciadas
    await L('POST', `/api/documentos/aplicar/${pid}`);
    const docs = (await L('GET', `/api/documentos/documentos?f_proyecto_id=${pid}&limit=200`)).rows || [];
    for (const doc of docs) {
      const md = DILIGENCIADOS[doc.titulo]; if (!md) continue;
      await L('PATCH', `/api/documentos/documentos/${doc.id}`, { bloques: aBloques(md), descripcion: `Ejemplo diligenciado: ${doc.descripcion || doc.titulo}`.slice(0, 300) });
    }
    const porT = (t) => docs.find((x) => x.titulo === t);
    for (const t of ['Acta de constitución del proyecto', 'Plan de comunicaciones']) {
      const x = porT(t); if (!x) continue;
      await L('POST', `/api/documentos/documentos/${x.id}/enviar`);
      await L('POST', '/api/oficina/decidir', { tipo: 'documento', id: x.id, decision: 'aprobado', nota: 'Aprobado por el sponsor' });
    }
    const reg = porT('Registro de interesados'); if (reg) await L('POST', `/api/documentos/documentos/${reg.id}/enviar`);
    // Acta de reunión adicional (documento propio del proyecto)
    await L('POST', '/api/documentos/documentos', { proyecto_id: pid, carpeta: '3. Ejecución', fase: 'ejecucion', titulo: 'Acta de comité · semana 8', descripcion: 'Decisiones del comité de seguimiento', bloques: aBloques(DILIGENCIADOS['Acta de reunión']) });

    // Cierre y mejora (durante el proyecto también se aprende)
    await L('POST', '/api/cierre/lecciones', { proyecto_id: pid, fase: 'planificacion', tipo: 'acierto', categoria: 'Interesados', situacion: 'Los talleres de diseño con jefes de zona bajaron la resistencia', recomendacion: 'Involucrar a los usuarios clave desde el diseño' });
    await L('POST', '/api/cierre/lecciones', { proyecto_id: pid, fase: 'ejecucion', tipo: 'mejora', categoria: 'Integraciones', situacion: 'La integración se estimó sin probar la API de facturación', recomendacion: 'Hacer una prueba de concepto técnica antes de comprometer fechas' });
    await L('POST', '/api/cierre/beneficios', { proyecto_id: pid, nombre: 'Tasa de cierre de oportunidades', tipo: 'financiero', indicador: 'Oportunidades ganadas / total', linea_base: '18 %', meta: '25 %', valor_esperado: 450000000, estado: 'esperado' });
    await L('POST', '/api/cierre/evaluaciones', { proyecto_id: pid, nombre: 'Caso de negocio', inversion: 300000000, tasa: 12, flujos: [90000000, 150000000, 170000000, 170000000] });

    await audit(c, 'Cargó el proyecto de ejemplo PMI', { modulo: 'proyectos' });
    return json({ id: pid }, 201);
  });
}
