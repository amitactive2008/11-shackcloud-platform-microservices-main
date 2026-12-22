// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  db.js = this service's OWN database: PostgreSQL database "quotes" (user "quote").
//  No other service can read these tables. Other services learn about quotes
//  only through the events this service publishes.
// =====================================================================
import pg from 'pg';
import { RATE_CARD, priceQuote, validUntil } from './pricing.js';

pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));   // NUMERIC -> number
pg.types.setTypeParser(1082, (v) => v);                                  // DATE stays 'YYYY-MM-DD'

export const pool = new pg.Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'quotes',
  user: process.env.DB_USER || 'quote',
  password: process.env.DB_PASSWORD || 'quote123',
  max: 10,
  connectionTimeoutMillis: 3000,
});
pool.on('error', (err) => console.error(`PostgreSQL connection lost: ${err.message}`));

const SCHEMA = `
CREATE TABLE IF NOT EXISTS quotes (
  id            SERIAL PRIMARY KEY,
  number        VARCHAR(20) UNIQUE NOT NULL,
  prospect      VARCHAR(120) NOT NULL,
  contact_name  VARCHAR(80)  NOT NULL,
  email         VARCHAR(120) NOT NULL,
  opportunity   VARCHAR(160) NOT NULL,
  sales_owner   VARCHAR(80)  NOT NULL,
  status        VARCHAR(10)  NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SENT','WON','LOST')),
  discount_pct  NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (discount_pct BETWEEN 0 AND 20),
  subtotal      NUMERIC(14,2) NOT NULL,
  discount      NUMERIC(14,2) NOT NULL,
  gst           NUMERIC(14,2) NOT NULL,
  total         NUMERIC(14,2) NOT NULL,
  sent_on       DATE,
  valid_until   DATE,
  won_event_id  VARCHAR(40),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS quote_lines (
  id          SERIAL PRIMARY KEY,
  quote_id    INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  code        VARCHAR(10) NOT NULL,
  description VARCHAR(120) NOT NULL,
  unit        VARCHAR(30)  NOT NULL,
  quantity    NUMERIC(10,2) NOT NULL CHECK (quantity > 0),
  rate        NUMERIC(12,2) NOT NULL,
  amount      NUMERIC(14,2) NOT NULL
);`;

const SAMPLES = [
  { prospect: 'Kaveri Foods Pvt Ltd', contactName: 'Meera Iyer', email: 'meera.iyer@kaverifoods.example', opportunity: 'AWS landing zone + EKS for online ordering', salesOwner: 'Neha Kapoor', discountPct: 5, status: 'SENT', sentDaysAgo: 4,
    lines: [{ code: 'MIG', quantity: 3 }, { code: 'K8S-CP', quantity: 1 }, { code: 'K8S-N', quantity: 4 }, { code: 'SUP-G', quantity: 1 }] },
  { prospect: 'Nimbus EdTech', contactName: 'Arjun Mehta', email: 'arjun@nimbusedtech.example', opportunity: 'CI/CD platform and DevSecOps pipelines', salesOwner: 'Neha Kapoor', discountPct: 8, status: 'SENT', sentDaysAgo: 9,
    lines: [{ code: 'CICD', quantity: 1 }, { code: 'CON', quantity: 80 }, { code: 'MON', quantity: 1 }] },
  { prospect: 'Coastal Logistics', contactName: 'Farhan Ali', email: 'farhan.ali@coastal.example', opportunity: '24x7 managed operations for 12 VMs', salesOwner: 'Neha Kapoor', discountPct: 0, status: 'DRAFT',
    lines: [{ code: 'VM-M', quantity: 12 }, { code: 'MON', quantity: 1 }, { code: 'SUP-P', quantity: 1 }] },
  { prospect: 'Urban Mart', contactName: 'Sneha Joshi', email: 'sneha.joshi@urbanmart.example', opportunity: 'Black Friday scale-out on Kubernetes', salesOwner: 'Neha Kapoor', discountPct: 15, status: 'LOST', sentDaysAgo: 25,
    lines: [{ code: 'K8S-N', quantity: 10 }, { code: 'CON', quantity: 60 }] },
];
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

export async function insertQuote(q) {
  const priced = priceQuote(q.lines, q.discountPct || 0);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [{ n }] } = await client.query('SELECT COUNT(*)::int AS n FROM quotes');
    const number = `QT-2026-${2001 + n}`;
    const sentOn = q.sentDaysAgo !== undefined ? daysAgo(q.sentDaysAgo) : null;
    const { rows: [row] } = await client.query(
      `INSERT INTO quotes (number, prospect, contact_name, email, opportunity, sales_owner, status, discount_pct, subtotal, discount, gst, total, sent_on, valid_until)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [number, q.prospect, q.contactName, q.email, q.opportunity, q.salesOwner, q.status || 'DRAFT', priced.discountPct,
       priced.subtotal, priced.discount, priced.gst, priced.total, sentOn, sentOn ? validUntil(sentOn) : null]);
    for (const l of priced.lines) {
      await client.query('INSERT INTO quote_lines (quote_id, code, description, unit, quantity, rate, amount) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [row.id, l.code, l.description, l.unit, l.quantity, l.rate, l.amount]);
    }
    await client.query('COMMIT');
    return number;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function initDb() {
  await pool.query(SCHEMA);
  const { rows: [{ n }] } = await pool.query('SELECT COUNT(*)::int AS n FROM quotes');
  if (n === 0) {
    for (const q of SAMPLES) await insertQuote(q);
    console.log(`Seeded ${SAMPLES.length} sample quotes`);
  }
}

export { RATE_CARD };
