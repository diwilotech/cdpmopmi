export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });

export async function readJson(request) {
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new HttpError(400, 'El cuerpo JSON no es válido.');
  }
}

export function errorResponse(error) {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  console.error('Error procesando solicitud:', error);
  return json({ error: 'Ocurrió un error interno. Intenta de nuevo.' }, 500);
}

export function getCookie(request, name) {
  const cookies = request.headers.get('cookie') || '';
  const entry = cookies.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? entry.slice(name.length + 1) : '';
}

export function text(value, { required = false, max = 500, label = 'Campo' } = {}) {
  const result = String(value ?? '').trim();
  if (required && !result) throw new HttpError(400, `${label} es requerido.`);
  if (result.length > max) throw new HttpError(400, `${label} supera el máximo de ${max} caracteres.`);
  return result;
}

export function email(value, { required = false } = {}) {
  const result = text(value, { required, max: 254, label: 'Correo' }).toLowerCase();
  if (result && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) throw new HttpError(400, 'El correo no es válido.');
  return result;
}

export function validDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const date = String(value);
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) {
    throw new HttpError(400, 'La fecha de pago no es válida.');
  }
  return date;
}
