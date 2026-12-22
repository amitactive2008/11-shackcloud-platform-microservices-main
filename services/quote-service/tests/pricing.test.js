// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  UNIT TESTS for the quotation rules (src/pricing.js): pricing, discount,
//  GST, approval, status changes and validity. No Redis, no PostgreSQL.
//  Node.js built-in test runner - run with:  npm test
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RATE_CARD, canMove, needsApproval, priceQuote, validUntil, validateQuote } from '../src/pricing.js';

const validQuote = {
  prospect: 'Kaveri Foods Pvt Ltd', contactName: 'Meera Iyer', email: 'meera.iyer@kaverifoods.example',
  opportunity: 'AWS landing zone', discountPct: 5, lines: [{ code: 'CON', quantity: 10 }],
};

test('the rate card has compute, platform, support and consulting items', () => {
  const categories = new Set(RATE_CARD.map((r) => r.category));
  for (const c of ['Compute', 'Platform', 'Support', 'Consulting']) assert.ok(categories.has(c), c);
});

test('line amount = quantity x rate', () => {
  const q = priceQuote([{ code: 'CON', quantity: 10 }]);   // 10 hours x 3,500
  assert.equal(q.lines[0].amount, 35000);
  assert.equal(q.subtotal, 35000);
});

test('discount is taken off before 18% GST is added', () => {
  const q = priceQuote([{ code: 'CON', quantity: 10 }], 10);
  assert.equal(q.discount, 3500);    // 10% of 35,000
  assert.equal(q.taxable, 31500);
  assert.equal(q.gst, 5670);         // 18% of 31,500
  assert.equal(q.total, 37170);
});

test('an unknown rate code is rejected', () => {
  assert.throws(() => priceQuote([{ code: 'NOPE', quantity: 1 }]), /Unknown rate code/);
});

test('a complete quote passes validation', () => {
  assert.equal(validateQuote(validQuote), null);
});

test('a quote without lines is rejected', () => {
  assert.match(validateQuote({ ...validQuote, lines: [] }), /at least one line/);
});

test('discount above 20% is rejected', () => {
  assert.match(validateQuote({ ...validQuote, discountPct: 25 }), /Discount must be between 0 and 20/);
});

test('discount above 10% needs the sales head approval', () => {
  assert.equal(needsApproval(10), false);
  assert.equal(needsApproval(12), true);
});

test('a quote moves DRAFT -> SENT -> WON, and a WON quote is final', () => {
  assert.equal(canMove('DRAFT', 'SENT'), true);
  assert.equal(canMove('SENT', 'WON'), true);
  assert.equal(canMove('WON', 'LOST'), false);
  assert.equal(canMove('DRAFT', 'WON'), false);
});

test('a quote is valid for 30 days from the day it is sent', () => {
  assert.equal(validUntil('2026-12-01'), '2026-12-31');
});
