import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { apiClient } from './client.js';

function createJsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: vi.fn().mockResolvedValue(body),
  };
}

describe('apiClient', () => {
  beforeEach(() => {
    apiClient.setAccessToken(null);
    apiClient.setOnAuthFailure(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('injects Authorization header and credentials include on requests', async () => {
    apiClient.setAccessToken('initial-token');
    const fetchMock = vi.fn().mockResolvedValue(createJsonResponse(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    const data = await apiClient.get('/tickets');

    expect(data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/tickets');
    expect(options.credentials).toBe('include');
    expect(options.headers.Authorization).toBe('Bearer initial-token');
  });

  it('retries once with new token after 401 and POST /auth/refresh success', async () => {
    apiClient.setAccessToken('expired-token');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } }))
      .mockResolvedValueOnce(createJsonResponse(200, { accessToken: 'fresh-token', user: { id: 'u1' } }))
      .mockResolvedValueOnce(createJsonResponse(200, { items: [1, 2] }));

    vi.stubGlobal('fetch', fetchMock);

    const result = await apiClient.get('/tickets');

    expect(result).toEqual({ items: [1, 2] });
    expect(apiClient.getAccessToken()).toBe('fresh-token');
    expect(fetchMock).toHaveBeenCalledTimes(3);

    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/refresh');
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');
    expect(fetchMock.mock.calls[1][1].credentials).toBe('include');

    expect(fetchMock.mock.calls[2][0]).toBe('/api/tickets');
    expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer fresh-token');
  });

  it('deduplicates concurrent 401 refreshes into a single POST /auth/refresh call', async () => {
    apiClient.setAccessToken('expired-token');

    let resolveRefresh;
    const refreshPromise = new Promise((resolve) => {
      resolveRefresh = resolve;
    });

    const fetchMock = vi.fn((url, options) => {
      if (url === '/api/auth/refresh') {
        return refreshPromise;
      }
      if (options.headers.Authorization === 'Bearer expired-token') {
        return Promise.resolve(createJsonResponse(401, { error: { message: 'Expired' } }));
      }
      if (options.headers.Authorization === 'Bearer new-shared-token') {
        return Promise.resolve(createJsonResponse(200, { url }));
      }
      return Promise.resolve(createJsonResponse(500, { error: { message: 'Unexpected' } }));
    });

    vi.stubGlobal('fetch', fetchMock);

    const req1 = apiClient.get('/tickets');
    const req2 = apiClient.get('/users');

    // Wait a tick so both initial requests have hit 401 and triggered refresh
    await Promise.resolve();
    await Promise.resolve();

    resolveRefresh(createJsonResponse(200, { accessToken: 'new-shared-token', user: { id: 'u1' } }));

    const [res1, res2] = await Promise.all([req1, req2]);

    expect(res1).toEqual({ url: '/api/tickets' });
    expect(res2).toEqual({ url: '/api/users' });

    const refreshCalls = fetchMock.mock.calls.filter(([u]) => u === '/api/auth/refresh');
    expect(refreshCalls).toHaveLength(1);
  });

  it('clears token and calls onAuthFailure when refresh fails', async () => {
    apiClient.setAccessToken('expired-token');
    const onAuthFailure = vi.fn();
    apiClient.setOnAuthFailure(onAuthFailure);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(401, { error: { message: 'Expired' } }))
      .mockResolvedValueOnce(createJsonResponse(401, { error: { message: 'Invalid refresh token' } }));

    vi.stubGlobal('fetch', fetchMock);

    await expect(apiClient.get('/tickets')).rejects.toThrow();

    expect(apiClient.getAccessToken()).toBeNull();
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
  });

  it('does not attempt refresh on /auth/login 401', async () => {
    const onAuthFailure = vi.fn();
    apiClient.setOnAuthFailure(onAuthFailure);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(401, { error: { message: 'Invalid credentials' } }));

    vi.stubGlobal('fetch', fetchMock);

    await expect(apiClient.post('/auth/login', { email: 'a@b.com', password: '123' })).rejects.toThrow(
      'Invalid credentials'
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onAuthFailure).not.toHaveBeenCalled();
  });
});
