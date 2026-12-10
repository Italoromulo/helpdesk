const BASE_URL = import.meta.env.VITE_API_URL || '/api';
const AUTH_BYPASS_PATHS = ['/auth/login', '/auth/register', '/auth/refresh'];

let accessToken = null;
let refreshPromise = null;
let onAuthFailureCallback = null;

function isAuthBypassPath(path) {
  return AUTH_BYPASS_PATHS.some((bypass) => path.startsWith(bypass));
}

async function parseResponseBody(res) {
  const contentType = res.headers?.get?.('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      return await res.json();
    } catch {
      return null;
    }
  }
  try {
    const text = await res.text();
    return text || null;
  } catch {
    return null;
  }
}

async function buildApiError(res) {
  const data = await parseResponseBody(res);
  const message =
    data?.error?.message ||
    data?.message ||
    `Erro na requisição (${res.status})`;
  const error = new Error(message);
  error.status = res.status;
  error.code = data?.error?.code || null;
  error.details = data?.error?.details || null;
  error.data = data;
  return error;
}

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${BASE_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
        });

        if (!res.ok) {
          throw await buildApiError(res);
        }

        const data = await parseResponseBody(res);
        const newToken = data?.accessToken || null;
        if (!newToken) {
          throw new Error('Token de acesso ausente na resposta de refresh');
        }
        accessToken = newToken;
        return newToken;
      } catch (err) {
        accessToken = null;
        if (typeof onAuthFailureCallback === 'function') {
          onAuthFailureCallback(err);
        }
        throw err;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

async function performFetch(path, options = {}, hasRetried = false) {
  const headers = { ...(options.headers || {}) };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (res.status === 401 && !hasRetried && !isAuthBypassPath(path)) {
    await refreshAccessToken();
    return performFetch(path, options, true);
  }

  return res;
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await performFetch(path, { ...options, headers });

  if (!res.ok) {
    throw await buildApiError(res);
  }

  if (res.status === 204) {
    return null;
  }

  return parseResponseBody(res);
}

export const apiClient = {
  setAccessToken(token) {
    accessToken = token || null;
  },

  getAccessToken() {
    return accessToken;
  },

  setOnAuthFailure(callback) {
    onAuthFailureCallback = typeof callback === 'function' ? callback : null;
  },

  get(path, options = {}) {
    return request(path, { ...options, method: 'GET' });
  },

  post(path, body, options = {}) {
    return request(path, {
      ...options,
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  },

  patch(path, body, options = {}) {
    return request(path, {
      ...options,
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  },

  delete(path, options = {}) {
    return request(path, { ...options, method: 'DELETE' });
  },

  upload(path, formData, options = {}) {
    return request(path, {
      ...options,
      method: 'POST',
      body: formData,
    });
  },

  async downloadFile(path, filename = 'download') {
    const res = await performFetch(path, { method: 'GET' });
    if (!res.ok) {
      throw await buildApiError(res);
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  getAccessToken() {
    return accessToken;
  },

  getBaseUrl() {
    return BASE_URL;
  },
};
