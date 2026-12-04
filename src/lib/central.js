import { HttpError } from '../http.js';
import { APP, CENTRALES, activeModuleIds, allModules, roleReaches } from './modules.js';

const needModules = (env) => {
  if (!env.MODULOS) throw new HttpError(503, 'Falta la conexión con Diwilo Modulos (service binding MODULOS).');
  return env.MODULOS;
};

export const isCentralApi = (path) => CENTRALES.some((id) => path === `/api/${id}` || path.startsWith(`/api/${id}/`));
export const centralModuleOf = (path) => CENTRALES.find((id) => path === `/api/${id}` || path.startsWith(`/api/${id}/`));

async function contextOf(context) {
  const { env, session, req } = context;
  const settings = await env.DB.prepare(
    'SELECT tema, modo, logo_key FROM business_settings WHERE business_id = ?',
  ).bind(session.business_id).first();
  const active = new Set(await activeModuleIds(env, session.business_id));
  const result = {
    app: APP.id,
    business: {
      id: session.business_id,
      name: session.business_name,
      logo: settings?.logo_key ? '/api/settings/logo' : null,
      tema: settings?.tema || APP.tema,
      modo: settings?.modo === 'dark' ? 'dark' : 'light',
    },
    role: session.role,
    readOnly: session.read_only,
    user: { id: session.user_id, name: session.name, email: session.email },
    origin: new URL(req.url).origin,
    via: 'app',
    modulos: CENTRALES.filter((id) => active.has(id)),
  };
  if (context.url.pathname.startsWith('/api/ai/') || context.url.pathname === '/api/dashboard/agentes') {
    const own = (await allModules(env)).filter((module) => module.tipo === 'propio'
      && active.has(module.id) && roleReaches(session.role, module.permisos?.ver || 'staff'));
    result.propias = {
      modulos: own.map(({ id, nombre, descripcion, permisos }) => ({
        id, nombre, descripcion: descripcion || null, permisos, tipo: 'propio',
      })),
      catalogo: [],
      pendientes: async () => [],
      ejecutar: async () => ({ ok: false, error: 'Herramienta propia no disponible.', status: 404 }),
    };
  }
  return result;
}

export async function centralApi(context) {
  const service = needModules(context.env);
  const body = ['GET', 'HEAD'].includes(context.req.method) ? null : await context.req.text();
  const result = await service.call(await contextOf(context), {
    method: context.req.method,
    path: context.url.pathname,
    query: context.url.search,
    body,
  });
  if (result.audit?.length) {
    await context.env.DB.batch(result.audit.map((entry) => context.env.DB.prepare(
      'INSERT INTO audit_log (business_id, user_id, origen, modulo, accion, detalle) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(context.session.business_id, context.session.user_id, entry.origen || 'app',
      entry.modulo, entry.accion,
      typeof entry.detalle === 'string' ? entry.detalle : JSON.stringify(entry.detalle ?? null))));
  }
  return new Response(result.body, { status: result.status, headers: result.headers });
}

export async function centralPage(env, request, id) {
  const service = needModules(env);
  const [shellResponse, main] = await Promise.all([
    env.ASSETS.fetch(new Request(new URL('/staff/', request.url), { headers: request.headers })),
    service.asset(`/m/${id}.html`),
  ]);
  if (main.status !== 200) throw new HttpError(404, 'Página no encontrada.');
  const shell = await shellResponse.text();
  const title = /data-titulo="([^"]+)"/.exec(main.body)?.[1] || id;
  const html = shell
    .replace(/<main class="dw-main"[\s\S]*?<\/main>/, main.body.trim())
    .replace(/<title>[^<]*<\/title>/, `<title>${title} · PMO PMI</title>`)
    .replace(/<script type="module" src="\/assets\/app\.js"><\/script>/, `<script src="/m/${id}.js"></script>`);
  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function centralAsset(env, path) {
  const asset = await needModules(env).asset(path);
  return new Response(asset.body, {
    status: asset.status,
    headers: { 'content-type': asset.type, 'cache-control': 'no-cache' },
  });
}

export async function centralPublic(env, url, request) {
  const notFound = () => new Response('Este enlace no existe.', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
  const service = needModules(env);

  if (url.pathname.startsWith('/l/') && CENTRALES.includes('marketing')) {
    const link = await service.link(APP.id, decodeURIComponent(url.pathname.slice(3)));
    if (!link) return notFound();
    const business = await env.DB.prepare(
      "SELECT slug FROM businesses WHERE id = ? AND status = 'active' AND archived_at IS NULL",
    ).bind(link.business_id).first();
    if (!business || !(await activeModuleIds(env, link.business_id)).includes('marketing')) return notFound();
    await service.click(APP.id, link.id);
    let destination = link.url;
    if (destination.startsWith('/c/')) destination = `${url.origin}${destination}`;
    else if (destination.startsWith('/')) destination = `${url.origin}/${business.slug || ''}${destination}`;
    return Response.redirect(destination, 302);
  }

  if (url.pathname.startsWith('/c/') && CENTRALES.includes('marketing')) {
    const result = await service.tarjeta(APP.id, decodeURIComponent(url.pathname.slice(3)), url.origin, {
      bot: /bot|crawl|spider|preview/i.test(request.headers.get('user-agent') || ''),
    });
    if (result.business_id) {
      const business = await env.DB.prepare(
        "SELECT id FROM businesses WHERE id = ? AND status = 'active' AND archived_at IS NULL",
      ).bind(result.business_id).first();
      if (!business || !(await activeModuleIds(env, result.business_id)).includes('marketing')) return notFound();
    }
    const body = result.base64 ? Uint8Array.from(atob(result.body), (char) => char.charCodeAt(0)) : result.body;
    return new Response(result.status === 302 ? null : body, { status: result.status, headers: result.headers });
  }

  if (url.pathname.startsWith('/chat/') && CENTRALES.includes('ai')) {
    const result = await service.chat(APP.id, decodeURIComponent(url.pathname.slice(6)), {
      method: request.method,
      query: url.search,
      body: request.method === 'POST' ? (await request.text()).slice(0, 4000) : null,
      meta: { country: request.headers.get('cf-ipcountry'), ua: request.headers.get('user-agent') },
      origin: url.origin,
    });
    if (result.business_id && !await env.DB.prepare(
      "SELECT 1 FROM businesses WHERE id = ? AND status = 'active' AND archived_at IS NULL",
    ).bind(result.business_id).first()) return notFound();
    return new Response(result.body, { status: result.status, headers: result.headers });
  }

  if (url.pathname.startsWith('/v1/') && CENTRALES.includes('ai')) {
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-allow-methods': 'GET, OPTIONS',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Solo GET' }), {
        status: 405,
        headers: { ...cors, 'content-type': 'application/json' },
      });
    }
    const token = /^Bearer\s+(\S+)/i.exec(request.headers.get('authorization') || '')?.[1] || '';
    const result = await service.apiPublica(APP.id, token, url.pathname, url.search);
    return new Response(result.body, { status: result.status, headers: result.headers });
  }

  if (url.pathname.startsWith('/validar/') && CENTRALES.includes('finanzas')) {
    const result = await service.validar(APP.id, decodeURIComponent(url.pathname.slice(9)), url.origin);
    return new Response(result.body, {
      status: result.status,
      headers: { ...result.headers, 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' },
    });
  }

  return notFound();
}
