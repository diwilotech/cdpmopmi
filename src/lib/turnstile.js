import { HttpError } from '../http.js';

export async function verifyTurnstile(request, env, token) {
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    throw new HttpError(503, 'La verificación de seguridad no está configurada. Avísale a Diwilo.');
  }
  if (typeof token !== 'string' || !token || token.length > 2048) {
    throw new HttpError(400, 'Completa la verificación de seguridad.');
  }
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) form.append('remoteip', ip);
  let result;
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(8000),
    });
    result = await response.json();
  } catch {
    throw new HttpError(503, 'No pudimos verificar tu acceso. Intenta de nuevo.');
  }
  if (!result?.success) throw new HttpError(403, 'La verificación de seguridad no pasó. Intenta de nuevo.');
}
