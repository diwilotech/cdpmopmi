import { WorkerEntrypoint } from 'cloudflare:workers';
import { dispatchApi } from './api.js';
import { loadSession } from './auth.js';
import { errorResponse, HttpError } from './http.js';
import { handlePlatform, makePlatformRequest } from './platform.js';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'x-frame-options': 'SAMEORIGIN',
};

async function asset(env, request, path) {
  const url = new URL(request.url);
  url.pathname = path;
  return env.ASSETS.fetch(new Request(url, request));
}

async function workerFetch(request, env, ctx) {
  const url = new URL(request.url);
  try {
    let response;
    if (url.pathname.startsWith('/api/platform/')) {
      response = await handlePlatform(
        request, env, request.method, url.pathname.slice('/api/platform'.length),
      );
    } else if (url.pathname.startsWith('/api/')) {
      if (request.method !== 'GET' && request.headers.get('x-app') !== '1') {
        throw new HttpError(403, 'Solicitud no permitida.');
      }
      response = await dispatchApi(request, env);
    } else if (url.pathname === '/') {
      response = Response.redirect(
        `${url.origin}${await loadSession(request, env) ? '/admin/' : '/admin/login'}`,
        302,
      );
    } else if (url.pathname === '/admin') {
      response = Response.redirect(`${url.origin}/admin/`, 302);
    } else if (url.pathname === '/admin/login' || url.pathname === '/admin/login/') {
      response = await loadSession(request, env)
        ? Response.redirect(`${url.origin}/admin/`, 302)
        : await asset(env, request, '/login');
    } else if (url.pathname === '/admin/' || url.pathname === '/admin/index.html') {
      if (!await loadSession(request, env)) {
        response = Response.redirect(`${url.origin}/admin/login`, 302);
      } else {
        response = await asset(env, request, '/');
        const headers = new Headers(response.headers);
        headers.set('cache-control', 'no-store');
        response = new Response(response.body, { status: response.status, headers });
      }
    } else {
      response = await env.ASSETS.fetch(request);
    }
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  } catch (error) {
    const response = errorResponse(error);
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);
    return new Response(response.body, { status: response.status, headers });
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
