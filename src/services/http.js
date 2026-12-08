export async function requestJSON(path, { method = 'GET', body, csrf, capability, revision, signal, fetcher = globalThis.fetch, publiclyCacheable = false } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (csrf) headers['X-CSRF-Token'] = csrf;
  if (capability) headers.Authorization = `Bearer ${capability}`;
  if (revision !== undefined) headers['If-Match'] = `"${revision}"`;
  const response = await fetcher(path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal,
    credentials: publiclyCacheable ? 'omit' : 'same-origin',
    cache: publiclyCacheable ? 'default' : 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  const value = await response.json().catch(() => null);
  if (!response.ok || !value || typeof value !== 'object') {
    const error = new Error(value?.code ?? 'unavailable');
    Object.assign(error, { status: response.status, code: value?.code ?? 'unavailable' });
    throw error;
  }
  return value;
}
