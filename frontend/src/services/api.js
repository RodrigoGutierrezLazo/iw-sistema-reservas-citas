export class ApiError extends Error {
  constructor(status, message, code = 'API_ERROR', details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const sessionListeners = new Set();

export function onSessionRevalidation(listener) {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}

export function getIdempotentAttempt(previous, body) {
  const serialized = JSON.stringify(body);
  return previous?.serialized === serialized ? previous : { serialized, key: crypto.randomUUID() };
}

async function request(path, options = {}) {
  const { method = 'GET', body, headers = {}, idempotencyKey, signal } = options;

  const finalHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
  }
  if (idempotencyKey) {
    finalHeaders['Idempotency-Key'] = idempotencyKey;
  }

  let response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'include',
      headers: finalHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'No se pudo conectar al servidor. Intenta nuevamente.', 'NETWORK_ERROR');
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json().catch(() => null) : null;
  signal?.throwIfAborted();

  if (!response.ok) {
    if (!path.startsWith('/auth/') && (response.status === 401 || payload?.code === 'RBAC_FORBIDDEN')) {
      sessionListeners.forEach((listener) => listener());
    }
    throw new ApiError(
      response.status,
      payload?.message || `Error HTTP ${response.status}`,
      payload?.code || 'HTTP_ERROR',
      payload?.details || null,
    );
  }

  if (!payload) throw new ApiError(response.status, 'El servidor devolvió una respuesta inválida.', 'INVALID_RESPONSE');
  return payload;
}

export const api = {
  get: (path, opts = {}) => request(path, { ...opts, method: 'GET' }),
  post: (path, body, opts = {}) => request(path, { method: 'POST', body, ...opts }),
  put: (path, body, opts = {}) => request(path, { method: 'PUT', body, ...opts }),
  patch: (path, body, opts = {}) => request(path, { method: 'PATCH', body, ...opts }),
  del: (path) => request(path, { method: 'DELETE' }),
};
