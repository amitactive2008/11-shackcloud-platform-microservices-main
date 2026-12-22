// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  auth-service  (port 9001)  -  ENTRY POINT:  npm start
//  POST /auth/login   -> checks the password, creates a session in Redis, returns a signed JWT
//  POST /auth/logout  -> deletes the session
//  GET  /auth/me      -> who am I (token + session must both be valid)
//  The api-gateway checks every JWT's signature with the same JWT_SECRET, so other services
//  never see passwords or tokens - they only get the X-User / X-User-Role headers from the gateway.
// =====================================================================
import express from 'express';
import jwt from 'jsonwebtoken';
import { createClient } from 'redis';
import { randomUUID } from 'node:crypto';
import { verifyBrand, brandHeaders, brandInfo } from './brand.js';   // DevOps Shack branding - do not remove (see LICENSE)
import { LOCK_SECONDS, findUser, isLocked, verifyPassword, USERS } from './users.js';

verifyBrand();
const PORT = Number(process.env.PORT || 9001);
const JWT_SECRET = process.env.JWT_SECRET || 'change-me-shackcloud-local-secret';
const TOKEN_HOURS = Number(process.env.TOKEN_HOURS || 8);
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const redis = createClient({ url: REDIS_URL, disableOfflineQueue: true, socket: { connectTimeout: 2000, reconnectStrategy: () => 2000 } });
let lastErr = 0;
redis.on('error', (e) => { if (Date.now() - lastErr > 10000) console.error(`Redis unavailable: ${e.message}`); lastErr = Date.now(); });
redis.on('ready', () => console.log(`Connected to Redis ${REDIS_URL}`));

const app = express();
app.use(brandHeaders);
app.use(express.json());
const wrap = (fn) => (req, res) => fn(req, res).catch((err) => res.status(err.status || 500).json({ error: err.message }));

app.get('/auth/brand', brandInfo);
app.get('/auth/health', wrap(async (_req, res) => {
  const store = await redis.ping().then(() => 'UP').catch(() => 'DOWN');
  res.status(store === 'UP' ? 200 : 503).json({ service: 'auth-service', status: store === 'UP' ? 'UP' : 'DOWN', redis: store });
}));

app.post('/auth/login', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  const user = findUser(username);
  const failKey = `auth:failed:${String(username || '').toLowerCase()}`;
  const failed = Number(await redis.get(failKey)) || 0;
  if (isLocked(failed)) return res.status(429).json({ error: `Too many failed logins. Try again in ${await redis.ttl(failKey)} s.` });
  if (!user || !password || !verifyPassword(String(password), user.password)) {
    await redis.multi().incr(failKey).expire(failKey, LOCK_SECONDS).exec();
    return res.status(401).json({ error: 'Wrong username or password' });
  }
  await redis.del(failKey);
  const sid = randomUUID();
  const profile = { username: user.username, name: user.name, role: user.role, title: user.title };
  await redis.set(`auth:session:${sid}`, JSON.stringify({ ...profile, loginAt: new Date().toISOString() }), { EX: TOKEN_HOURS * 3600 });
  const token = jwt.sign({ sub: user.username, name: user.name, role: user.role, sid }, JWT_SECRET, { expiresIn: `${TOKEN_HOURS}h`, issuer: 'shackcloud-auth' });
  console.log(`login ok: ${user.username} (${user.role})`);
  res.json({ token, user: profile, expiresInHours: TOKEN_HOURS });
}));

function readToken(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  try { return jwt.verify(token, JWT_SECRET, { issuer: 'shackcloud-auth' }); } catch { return null; }
}

app.get('/auth/me', wrap(async (req, res) => {
  const claims = readToken(req);
  const session = claims && await redis.get(`auth:session:${claims.sid}`);
  if (!session) return res.status(401).json({ error: 'Not logged in (token invalid, expired or logged out)' });
  res.json(JSON.parse(session));
}));

app.post('/auth/logout', wrap(async (req, res) => {
  const claims = readToken(req);
  if (claims) await redis.del(`auth:session:${claims.sid}`);
  res.json({ loggedOut: true });
}));

app.get('/auth/users', (_req, res) => res.json(USERS.map(({ password, ...u }) => u)));   // demo accounts for the login page

app.get('/auth/sessions', wrap(async (_req, res) => {
  const keys = await redis.keys('auth:session:*');
  res.json({ activeSessions: keys.length });
}));

redis.connect().catch(() => {});
app.listen(PORT, '0.0.0.0', () => console.log(`auth-service on http://localhost:${PORT}  (sessions in Redis ${REDIS_URL})`));
