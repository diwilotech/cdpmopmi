import { WorkerEntrypoint } from 'cloudflare:workers';
import { dispatchApi } from './api.js';
import { loadSession, requireSession } from './auth.js';
import { errorResponse, HttpError } from './http.js';
import { handlePlatform, handleSso, makePlatformRequest } from './platform.js';
import { centralApi, centralAsset, centralModuleOf, centralPage, centralPublic, isCentralApi } from './lib/central.js';
import { CENTRALES, requireModule } from './lib/modules.js';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'x-frame-options': 'SAMEORIGIN',
};
const RESERVED_PATHS = new Set([
  'admin', 'api', 'app', 'assets', 'c', 'chat', 'css', 'icons', 'l', 'login',
  'm', 'platform', 'staff', 'v1', 'validar', 'js',
]);
const BUSINESS_SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/;

async function asset(env, request, path) {
  const url = new URL(request.url);
  url.pathname = path;
  return env.ASSETS.fetch(new Request(url, request));
}

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function centralRequest(request, env) {
  if (request.method !== 'GET' && request.headers.get('x-app') !== '1') {
    throw new HttpError(403, 'Solicitud no permitida.');
  }
  const session = await requireSession(request, env, { writable: request.method !== 'GET' });
  const context = { req: request, env, url: new URL(request.url), session };
  await requireModule(context, centralModuleOf(context.url.pathname));
  return centralApi(context);
}

async function workerFetch(request, env, ctx) {
  const url = new URL(request.url);
  try {
    let response;
    if (url.pathname.startsWith('/api/platform/')) {
      response = await handlePlatform(
        request, env, request.method, `${url.pathname.slice('/api/platform'.length)}${url.search}`,
      );
    } else if (url.pathname === '/api/sso' && request.method === 'GET') {
      response = await handleSso(request, env);
    } else if (url.pathname.startsWith('/api/') && isCentralApi(url.pathname)) {
      response = await centralRequest(request, env);
    } else if (url.pathname.startsWith('/api/')) {
      if (request.method !== 'GET' && request.headers.get('x-app') !== '1') {
        throw new HttpError(403, 'Solicitud no permitida.');
      }
      response = await dispatchApi(request, env);
    } else if (url.pathname === '/') {
      const session = await loadSession(request, env);
      response = session
        ? Response.redirect(`${url.origin}${session.business_slug ? `/${session.business_slug}` : '/staff/'}`, 302)
        : await asset(env, request, '/');
    } else if (url.pathname === '/admin' || url.pathname === '/admin/') {
      response = Response.redirect(`${url.origin}/staff/`, 302);
    } else if (url.pathname.startsWith('/admin/')) {
      response = Response.redirect(`${url.origin}/`, 302);
    } else if (request.method === 'GET' && /^\/[a-z0-9][a-z0-9-]{0,39}\/?$/.test(url.pathname)) {
      const slug = url.pathname.replace(/^\/|\/$/g, '');
      if (BUSINESS_SLUG.test(slug) && !RESERVED_PATHS.has(slug)) {
        const business = await env.DB.prepare(
          'SELECT slug FROM businesses WHERE slug = ? AND archived_at IS NULL',
        ).bind(slug).first();
        if (business) {
          const session = await loadSession(request, env);
          if (!session) {
            response = await asset(env, request, '/');
          } else if (session.business_slug && session.business_slug !== slug) {
            response = Response.redirect(`${url.origin}/${session.business_slug}`, 302);
          } else {
            response = await asset(env, request, '/staff/panel.html');
            const headers = new Headers(response.headers);
            headers.set('cache-control', 'no-store');
            response = new Response(response.body, { status: response.status, headers });
          }
        } else {
          response = await env.ASSETS.fetch(request);
        }
      } else {
        response = await env.ASSETS.fetch(request);
      }
    } else if (url.pathname === '/staff') {
      response = Response.redirect(`${url.origin}/staff/`, 302);
    } else if (url.pathname.startsWith('/staff/')) {
      const session = await loadSession(request, env);
      if (!session) {
        response = Response.redirect(`${url.origin}/`, 302);
      } else {
        const central = CENTRALES.find((id) =>
          url.pathname === `/staff/${id}.html` || url.pathname === `/staff/${id}`,
        );
        if (central) {
          const context = { req: request, env, url, session };
          await requireModule(context, central);
          response = await centralPage(env, request, central);
        } else {
          response = await env.ASSETS.fetch(request);
          const headers = new Headers(response.headers);
          headers.set('cache-control', 'no-store');
          response = new Response(response.body, { status: response.status, headers });
        }
      }
    } else if (url.pathname.startsWith('/m/')) {
      response = await centralAsset(env, url.pathname);
    } else if (['/l/', '/c/', '/chat/', '/v1/', '/validar/'].some((prefix) => url.pathname.startsWith(prefix))) {
      response = await centralPublic(env, url, request);
    } else {
      response = await env.ASSETS.fetch(request);
    }
    return withSecurityHeaders(response);
  } catch (error) {
    return withSecurityHeaders(errorResponse(error));
  }
}

export default { fetch: workerFetch };

export class Platform extends WorkerEntrypoint {
  async call(method, path, body, origin) {
    if (typeof path !== 'string' || !path.startsWith('/')) {
      return { status: 400, data: { error: 'Ruta inválida.' } };
    }
    const request = makePlatformRequest(method, path, body, origin);
    const response = await workerFetch(request, this.env, this.ctx);
    const content = response.status === 204 ? '' : await response.text();
    let data = {};
    try {
      data = content ? JSON.parse(content) : {};
    } catch {
      data = { error: content.slice(0, 300) };
    }
    return { status: response.status, data };
  }
}
