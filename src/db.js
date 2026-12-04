export const uuid = () => crypto.randomUUID();

export const todayColombia = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);

export const isExpired = (paidUntil) => Boolean(paidUntil && paidUntil < todayColombia());

export async function projectExists(env, businessId, code) {
  return env.DB.prepare('SELECT codigo FROM Projects WHERE business_id = ? AND codigo = ?')
    .bind(businessId, code).first();
}

export async function all(env, sql, ...values) {
  const result = await env.DB.prepare(sql).bind(...values).all();
  return result.results || [];
}
