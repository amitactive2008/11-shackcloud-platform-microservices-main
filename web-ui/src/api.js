// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// Every call goes to /api/... on the SAME origin. Vite (dev) forwards it to the api-gateway on :9000,
// which checks the login token and forwards it to the right microservice.
let token = null;
try { token = sessionStorage.getItem('shackcloud.token'); } catch { /* storage blocked */ }

export function setToken(t) {
  token = t;
  try { t ? sessionStorage.setItem('shackcloud.token', t) : sessionStorage.removeItem('shackcloud.token'); } catch { /* ignore */ }
}

async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { error: text }; }
  if (!res.ok) {
    const err = new Error((data && (data.error || data.detail)) || `HTTP ${res.status}`);
    err.status = res.status;
    err.servedBy = res.headers.get('X-Served-By');
    throw err;
  }
  return data;
}

export const api = { get: (p) => request('GET', p), post: (p, b) => request('POST', p, b || {}) };
