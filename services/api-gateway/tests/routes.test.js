// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// UNIT TESTS for the gateway routing table and role rules (src/routes.js).  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROUTES, isAllowed, matchRoute, targetUrl } from '../src/routes.js';

const route = (prefix) => ROUTES.find((r) => r.prefix === prefix);

test('the gateway routes to 7 services (the provisioning worker has no HTTP port, so no route)', () => {
  assert.equal(ROUTES.length, 7);
});

test('/api/quotes/... goes to quote-service with /api removed', () => {
  const m = matchRoute('/api/quotes/QT-2026-2001/status?x=1');
  assert.equal(m.route.service, 'quote-service');
  assert.equal(m.path, '/quotes/QT-2026-2001/status?x=1');
});

test('unknown paths are not routed', () => {
  assert.equal(matchRoute('/api/unknown/1'), null);
  assert.equal(matchRoute('/health'), null);
});

test('service URLs come from environment variables, with local defaults', () => {
  assert.equal(targetUrl(route('billing'), {}), 'http://localhost:9005');
  assert.equal(targetUrl(route('billing'), { BILLING_SERVICE_URL: 'http://10.0.2.15:9005' }), 'http://10.0.2.15:9005');
});

test('any logged-in user can read, nobody anonymous can', () => {
  assert.equal(isAllowed(route('billing'), 'GET', 'sales'), true);
  assert.equal(isAllowed(route('billing'), 'GET', undefined), false);
});

test('only the owning role (or admin) can change data', () => {
  assert.equal(isAllowed(route('quotes'), 'POST', 'sales'), true);
  assert.equal(isAllowed(route('quotes'), 'POST', 'ops'), false);
  assert.equal(isAllowed(route('provisioning'), 'POST', 'ops'), true);
  assert.equal(isAllowed(route('billing'), 'POST', 'admin'), true);
});

test('login is public', () => {
  assert.equal(isAllowed(route('auth'), 'POST', undefined), true);
});
