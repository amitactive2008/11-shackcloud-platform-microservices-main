// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  pricing.js = the BUSINESS RULES of ShackQuote (pure functions, no database).
//  How we price a proposal for a prospect:
//    line amount = quantity x rate (from the rate card)
//    discount    = up to 20% of the subtotal (more than 10% needs the sales head's approval)
//    GST         = 18% on the amount after discount
//    a quote is valid for 30 days from the day it is sent
//  Because these are plain functions they are easy to unit test (see tests/).
// =====================================================================
export const GST_RATE = 0.18;
export const MAX_DISCOUNT = 20;
export const APPROVAL_ABOVE_DISCOUNT = 10;
export const VALIDITY_DAYS = 30;

// The same rate card ShackBill uses to invoice: what we quote is what we bill.
export const RATE_CARD = [
  { code: 'VM-S', name: 'Virtual machine - small (2 vCPU / 4 GB)', unit: 'VM-month', rate: 4745, category: 'Compute' },
  { code: 'VM-M', name: 'Virtual machine - medium (4 vCPU / 16 GB)', unit: 'VM-month', rate: 13140, category: 'Compute' },
  { code: 'VM-L', name: 'Virtual machine - large (8 vCPU / 32 GB)', unit: 'VM-month', rate: 26280, category: 'Compute' },
  { code: 'K8S-N', name: 'Managed Kubernetes worker node', unit: 'node-month', rate: 8500, category: 'Platform' },
  { code: 'K8S-CP', name: 'Kubernetes control plane & management', unit: 'cluster-month', rate: 6000, category: 'Platform' },
  { code: 'MON', name: 'Monitoring & logging stack', unit: 'month', rate: 25000, category: 'Observability' },
  { code: 'SUP-S', name: 'Support plan - Silver (8x5)', unit: 'month', rate: 40000, category: 'Support' },
  { code: 'SUP-G', name: 'Support plan - Gold (24x7)', unit: 'month', rate: 90000, category: 'Support' },
  { code: 'SUP-P', name: 'Support plan - Platinum (24x7 + TAM)', unit: 'month', rate: 180000, category: 'Support' },
  { code: 'CON', name: 'DevOps consulting', unit: 'hour', rate: 3500, category: 'Consulting' },
  { code: 'CICD', name: 'CI/CD platform setup (one-time)', unit: 'project', rate: 150000, category: 'Consulting' },
  { code: 'MIG', name: 'Cloud migration (per application, one-time)', unit: 'application', rate: 220000, category: 'Consulting' },
];

export const STATUSES = ['DRAFT', 'SENT', 'WON', 'LOST'];

// Which status a quote may move to next (anything else is rejected)
export const NEXT_STATUS = {
  DRAFT: ['SENT', 'LOST'],
  SENT: ['WON', 'LOST'],
  WON: [],
  LOST: [],
};

const round2 = (n) => Math.round(n * 100) / 100;

/** lines = [{ code, quantity }]  ->  priced lines + subtotal, discount, GST and total */
export function priceQuote(lines, discountPct = 0) {
  const priced = lines.map((l) => {
    const rate = RATE_CARD.find((r) => r.code === l.code);
    if (!rate) throw Object.assign(new Error(`Unknown rate code: ${l.code}`), { status: 400 });
    const quantity = Number(l.quantity);
    return { code: rate.code, description: rate.name, unit: rate.unit, quantity, rate: rate.rate, amount: round2(quantity * rate.rate) };
  });
  const subtotal = round2(priced.reduce((sum, l) => sum + l.amount, 0));
  const discount = round2((subtotal * Number(discountPct)) / 100);
  const taxable = round2(subtotal - discount);
  const gst = round2(taxable * GST_RATE);
  const total = round2(taxable + gst);
  return { lines: priced, subtotal, discountPct: Number(discountPct), discount, taxable, gst, total };
}

/** Returns an error message, or null when the quote request is valid. */
export function validateQuote(q) {
  const required = ['prospect', 'contactName', 'email', 'opportunity'];
  const missing = required.filter((k) => !q[k] || String(q[k]).trim() === '');
  if (missing.length) return `Missing fields: ${missing.join(', ')}`;
  if (!/^\S+@\S+\.\S+$/.test(q.email)) return 'Please enter a valid email';
  if (!Array.isArray(q.lines) || q.lines.length === 0) return 'Add at least one line to the quote';
  for (const l of q.lines) {
    if (!RATE_CARD.some((r) => r.code === l.code)) return `Unknown rate code: ${l.code}`;
    if (!(Number(l.quantity) > 0)) return 'Every line needs a quantity greater than 0';
  }
  const d = Number(q.discountPct || 0);
  if (Number.isNaN(d) || d < 0 || d > MAX_DISCOUNT) return `Discount must be between 0 and ${MAX_DISCOUNT}%`;
  return null;
}

/** Discounts above 10% need the sales head's approval before the quote is sent. */
export const needsApproval = (discountPct) => Number(discountPct) > APPROVAL_ABOVE_DISCOUNT;

export function canMove(from, to) {
  return (NEXT_STATUS[from] || []).includes(to);
}

/** A quote sent on date d is valid until d + 30 days (YYYY-MM-DD). */
export function validUntil(sentOn) {
  const d = new Date(sentOn);
  d.setUTCDate(d.getUTCDate() + VALIDITY_DAYS);
  return d.toISOString().slice(0, 10);
}
