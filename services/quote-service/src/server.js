// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  quote-service  (port 9002)  -  ENTRY POINT:  npm start
//  Owns: quotes and the rate card (PostgreSQL database "quotes").
//  Publishes: quote.won  -> engagement-service creates the engagement,
//                           notification-service emails the client.
//  Every route lives under /quotes; the api-gateway forwards /api/quotes/... here.
// =====================================================================
import express from 'express';
import { verifyBrand, brandHeaders, brandInfo } from './brand.js';   // DevOps Shack branding - do not remove (see LICENSE)
import { pool, initDb, insertQuote, RATE_CARD } from './db.js';
import { NEXT_STATUS, canMove, needsApproval, priceQuote, validUntil, validateQuote } from './pricing.js';
import { startEvents, publish, eventsReady } from './events.js';

verifyBrand();
const PORT = Number(process.env.PORT || 9002);
const SERVICE = 'quote-service';
const app = express();
app.use(brandHeaders);
app.use(express.json());
const wrap = (fn) => (req, res) => fn(req, res).catch((err) => { console.error(err.message); res.status(err.status || 500).json({ error: err.message }); });

app.get('/quotes/brand', brandInfo);
app.get('/quotes/health', wrap(async (_req, res) => {
  const db = await pool.query('SELECT 1').then(() => 'UP').catch(() => 'DOWN');
  const events = eventsReady() ? 'UP' : 'DOWN';
  res.status(db === 'UP' ? 200 : 503).json({ service: SERVICE, status: db === 'UP' && events === 'UP' ? 'UP' : db === 'UP' ? 'DEGRADED' : 'DOWN', db, events });
}));

app.get('/quotes/rate-card', (_req, res) => res.json(RATE_CARD));

app.get('/quotes', wrap(async (req, res) => {
  const status = req.query.status && String(req.query.status).toUpperCase();
  const { rows } = await pool.query(
    `SELECT number, prospect, contact_name, email, opportunity, sales_owner, status, discount_pct, total, sent_on, valid_until
     FROM quotes ${status ? 'WHERE status = $1' : ''} ORDER BY id DESC`, status ? [status] : []);
  res.json(rows);
}));

app.get('/quotes/:number', wrap(async (req, res) => {
  const { rows: [q] } = await pool.query('SELECT * FROM quotes WHERE number = $1', [req.params.number]);
  if (!q) return res.status(404).json({ error: 'Quote not found' });
  const { rows: lines } = await pool.query('SELECT code, description, unit, quantity, rate, amount FROM quote_lines WHERE quote_id = $1 ORDER BY id', [q.id]);
  res.json({ ...q, lines, needs_approval: needsApproval(q.discount_pct), next_status: NEXT_STATUS[q.status] });
}));

app.post('/quotes/preview', (req, res) => {
  try { res.json({ ...priceQuote(req.body.lines || [], req.body.discountPct || 0), needsApproval: needsApproval(req.body.discountPct || 0) }); }
  catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/quotes', wrap(async (req, res) => {
  const error = validateQuote(req.body);
  if (error) return res.status(400).json({ error });
  const salesOwner = req.headers['x-user-name'] || req.body.salesOwner || 'Neha Kapoor';   // set by the api-gateway
  res.status(201).json({ number: await insertQuote({ ...req.body, salesOwner, status: 'DRAFT' }) });
}));

app.post('/quotes/:number/status', wrap(async (req, res) => {
  const { number } = req.params;
  const to = String(req.body.status || '').toUpperCase();
  const { rows: [q] } = await pool.query('SELECT * FROM quotes WHERE number = $1', [number]);
  if (!q) return res.status(404).json({ error: 'Quote not found' });
  if (!canMove(q.status, to)) return res.status(409).json({ error: `A ${q.status} quote cannot move to ${to}` });
  if (to === 'SENT' && needsApproval(q.discount_pct) && !req.body.approvedBy) {
    return res.status(409).json({ error: 'Discount above 10% needs the sales head\'s approval (approvedBy)' });
  }
  if (to === 'WON') {
    // The rest of the company only learns about the win through the event, so publish FIRST:
    // if RabbitMQ is down we refuse the change instead of winning a deal nobody else hears about.
    const event = await publish(SERVICE, 'quote.won', {
      quoteNumber: q.number, prospect: q.prospect, contactName: q.contact_name, email: q.email,
      opportunity: q.opportunity, salesOwner: q.sales_owner, total: q.total,
    });
    await pool.query("UPDATE quotes SET status = 'WON', won_event_id = $1 WHERE number = $2", [event.id, number]);
    return res.json({ number, status: 'WON', event: event.type, eventId: event.id });
  }
  const today = new Date().toISOString().slice(0, 10);
  if (to === 'SENT') await pool.query('UPDATE quotes SET status = $1, sent_on = $2, valid_until = $3 WHERE number = $4', [to, today, validUntil(today), number]);
  else await pool.query('UPDATE quotes SET status = $1 WHERE number = $2', [to, number]);
  res.json({ number, status: to });
}));

async function start() {
  startEvents(SERVICE);   // publisher only: connects in the background, reconnects on its own
  for (let attempt = 1; ; attempt++) {
    try { await initDb(); break; } catch (err) {
      if (attempt >= 30) { console.error('PostgreSQL not reachable:', err.message); process.exit(1); }
      console.log(`Waiting for PostgreSQL (${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432})... ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  app.listen(PORT, '0.0.0.0', () => console.log(`${SERVICE} on http://localhost:${PORT}`));
}
start();
