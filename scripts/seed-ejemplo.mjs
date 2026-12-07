// Llena la base LOCAL con una PMO de ejemplo: objetivos, portafolio, proyectos con cronograma, costos, equipo, entregables,
// riesgos, cambios, auditorías, lecciones, beneficios y evaluación financiera; Oficina PMO (roles, órdenes, central) y Documentación PMI.
// Uso: npm run db:migrate:local && node scripts/seed-ejemplo.mjs   (deja la app en http://localhost:8799 hasta Ctrl+C)
// Entra con el correo y la clave que imprime al final (o con la cookie de sesión). Nunca toca la base remota.
import { startApp, newBusiness, newMember, APP, TS_TOKEN } from './test-helpers.mjs';
import { demoBase, demoProyecto, demoCierre, PROYECTOS_DEMO } from './demo-datos.mjs';
import { demoEjemplo } from './demo-ejemplo.mjs';

await startApp();
const hoy = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);

const A = await newBusiness('PMO Ejemplo', { login: true });
const api = async (path, method = 'GET', body) => {
  const r = await A.app(path, { method, body });
  if (r.status >= 300) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
};
const ctx = await demoBase(api);
const ids = [];
for (let n = 0; n < PROYECTOS_DEMO.length; n++) ids.push(await demoProyecto(api, n, ctx, hoy));
await demoEjemplo((ruta, metodo = 'GET', body) => api(ruta, metodo, body), hoy);
await api('/api/documentos/aplicar-todos', 'POST');
await demoCierre(api, ids, hoy);
// Roles PMO (solo en local: necesitan personas del equipo)
for (const [rol, cargo] of [['sponsor', 'Vicepresidente comercial'], ['director_pmo', 'Director de la PMO'], ['analista_pmo', 'Analista PMO']]) {
  const m = await newMember(A.id, 'staff');
  const uid = (await m.app('/api/me')).data.user.id;
  await api(`/api/oficina/personas/${uid}`, 'PUT', { rol, cargo, certificaciones: rol === 'director_pmo' ? ['PMP', 'PfMP'] : rol === 'analista_pmo' ? ['CAPM'] : [] });
}

const login = await A.app('/api/auth/login', { method: 'POST', body: { email: A.mail, password: 'clave-segura-1', turnstile: TS_TOKEN } });
const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
console.log(`\nListo: ${APP}/${A.created.data.slug}\nCorreo: ${A.mail}\nClave: clave-segura-1\nCookie: ${cookie}\n(Ctrl+C para cerrar)`);
await new Promise(() => {});
