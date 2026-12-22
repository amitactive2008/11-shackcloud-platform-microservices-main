// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  api-gateway  (port 9000)  -  ENTRY POINT:  npm start
//  The ONLY door into the platform. The browser (web-ui) talks to the gateway, never to a service.
//  For every request it:
//    1. finds the service from the URL           (routes.js)
//    2. checks the login token (JWT) and the role  -> 401 / 403 if not allowed
//    3. adds X-Request-Id (to follow one request through all the logs), X-User, X-User-Role
//    4. forwards the request and streams the answer back  -> 503 if the service is down, 504 if too slow
//  GET /api/health asks all 8 services for their health in parallel.
// =====================================================================
import express from 'express';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { verifyBrand, brandHeaders, brandInfo } from './brand.js';   // DevOps Shack branding - do not remove (see LICENSE)
import { ROUTES, isAllowed, matchRoute, targetUrl } from './routes.js';

verifyBrand();
const PORT = Number(process.env.PORT || 9000);
const JWT_SECRET = process.env.JWT_SECRET || 'change-me-shackcloud-local-secret';
const app = express();
app.use(brandHeaders);

app.get('/api/brand', brandInfo);

// ---------- aggregated health of the whole platform ----------
function probe(route) {
  const started = Date.now();
  const url = `${targetUrl(route)}/${route.prefix}/health`;
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 1500 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        let detail = {};
        try { detail = JSON.parse(body); } catch { /* not JSON */ }
        resolve({ service: route.service, url: targetUrl(route), ms: Date.now() - started,
          status: detail.status || (res.statusCode === 200 ? 'UP' : 'DOWN'), detail });
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (err) => resolve({ service: route.service, url: targetUrl(route), ms: Date.now() - started, status: 'DOWN', error: err.message }));
  });
}

app.get('/api/health', async (_req, res) => {
  const services = await Promise.all(ROUTES.map(probe));
  const up = services.filter((s) => s.status === 'UP').length;
  res.json({ gateway: 'UP', status: up === services.length ? 'UP' : up === 0 ? 'DOWN' : 'DEGRADED', up, total: services.length, services });
});

// ---------- everything else under /api is proxied ----------
app.use('/api', (req, res) => {
  const match = matchRoute(req.originalUrl);
  if (!match) return res.status(404).json({ error: `No service handles ${req.originalUrl}` });
  const { route, path } = match;

  let claims = null;
  if (!route.public) {
    try {
      claims = jwt.verify((req.headers.authorization || '').replace(/^Bearer /, ''), JWT_SECRET, { issuer: 'shackcloud-auth' });
    } catch {
      return res.status(401).json({ error: 'Please log in (missing, invalid or expired token)' });
    }
  }
  if (!isAllowed(route, req.method, claims?.role)) {
    return res.status(403).json({ error: `Role "${claims?.role}" may not ${req.method} on ${route.service}` });
  }

  const requestId = req.headers['x-request-id'] || randomUUID();
  const target = new URL(path, targetUrl(route));
  const headers = { ...req.headers, host: target.host, 'x-request-id': requestId, 'x-forwarded-for': req.ip };
  delete headers['x-user']; delete headers['x-user-role']; delete headers['x-user-name'];   // never trust these from outside
  if (claims) Object.assign(headers, { 'x-user': claims.sub, 'x-user-name': claims.name, 'x-user-role': claims.role });

  const started = Date.now();
  const upstream = http.request(target, { method: req.method, headers, timeout: 10000 }, (up) => {
    res.status(up.statusCode);
    for (const [k, v] of Object.entries(up.headers)) if (v !== undefined) res.setHeader(k, v);
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Served-By', route.service);
    up.pipe(res);
    up.on('end', () => console.log(`${req.method} ${req.originalUrl} -> ${route.service} ${up.statusCode} ${Date.now() - started}ms [${requestId.slice(0, 8)}] ${claims?.sub || '-'}`));
  });
  upstream.on('timeout', () => upstream.destroy(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })));
  upstream.on('error', (err) => {
    if (res.headersSent) return res.end();
    const timedOut = err.code === 'TIMEOUT';
    console.error(`${req.method} ${req.originalUrl} -> ${route.service} FAILED: ${err.message}`);
    res.status(timedOut ? 504 : 503).json({ error: `${route.service} is ${timedOut ? 'too slow (timeout)' : 'not reachable'}`, service: route.service, requestId });
  });
  req.pipe(upstream);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`api-gateway on http://localhost:${PORT}`);
  for (const r of ROUTES) console.log(`  /api/${r.prefix.padEnd(14)} -> ${targetUrl(r)}  (${r.service})`);
});
