/* Thin wrapper over fetch. Every call returns parsed JSON or throws an Error
   carrying the server's message, so views can render it without re-checking. */
const API = (() => {
  async function call(method, path, body) {
    const res = await fetch('/api' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    let data = {};
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }
  const qs = (o = {}) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '' && v !== null) p.set(k, v);
    const s = p.toString();
    return s ? '?' + s : '';
  };
  return {
    get:  (p, q) => call('GET', p + qs(q)),
    post: (p, b) => call('POST', p, b || {}),
    put:  (p, b) => call('PUT', p, b || {}),
    patch:(p, b) => call('PATCH', p, b || {}),
    del:  (p)    => call('DELETE', p),
  };
})();
