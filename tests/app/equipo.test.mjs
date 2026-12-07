// Equipo: invitar, renombrar y quitar personas; el personal no administra el equipo.
export default async function ({ check, newBusiness, newMember }) {
  const A = await newBusiness('PMO Equipo', { login: true });
  const B = await newBusiness('PMO Otro Equipo', { login: true });
  const S = await newMember(A.id, 'staff');
  const inv = await A.app('/api/team', { method: 'POST', body: { email: `nuevo${Date.now()}@ejemplo.com`, name: 'Nuevo PM', role: 'staff' } });
  check('Equipo: invita a una persona con su enlace', inv.status === 201 && /#invite=/.test(inv.data.invite_url));
  check('Equipo: el personal no invita (403)', (await S.app('/api/team', { method: 'POST', body: { email: 'x@ejemplo.com' } })).status === 403);
  const ren = await A.app(`/api/team/${inv.data.id}`, { method: 'PATCH', body: { name: 'PM Renombrado' } });
  check('Equipo: cambia el nombre', ren.status === 200 && (await A.app('/api/team')).data.users.some((u) => u.name === 'PM Renombrado'));
  check('Equipo: otro negocio no ve ni toca a esta persona', !(await B.app('/api/team')).data.users.some((u) => u.id === inv.data.id) && (await B.app(`/api/team/${inv.data.id}`, { method: 'DELETE' })).status === 404);
  check('Equipo: quita a la persona', (await A.app(`/api/team/${inv.data.id}`, { method: 'DELETE' })).status === 200);
}
