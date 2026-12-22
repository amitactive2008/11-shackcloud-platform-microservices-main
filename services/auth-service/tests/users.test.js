// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// UNIT TESTS for the password and lock-out rules (src/users.js). No Redis needed.  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FAILED_LOGINS, USERS, findUser, hashPassword, isLocked, verifyPassword } from '../src/users.js';

test('a password is stored as salt:hash, never as plain text', () => {
  const stored = hashPassword('S3cret!');
  assert.ok(stored.includes(':'));
  assert.ok(!stored.includes('S3cret!'));
});

test('the right password verifies, a wrong one does not', () => {
  const stored = hashPassword('S3cret!');
  assert.equal(verifyPassword('S3cret!', stored), true);
  assert.equal(verifyPassword('wrong', stored), false);
});

test('the same password gives a different hash with a different salt', () => {
  assert.notEqual(hashPassword('same'), hashPassword('same'));
});

test('the account locks after 5 failed logins', () => {
  assert.equal(MAX_FAILED_LOGINS, 5);
  assert.equal(isLocked(4), false);
  assert.equal(isLocked(5), true);
});

test('there is one demo user per role', () => {
  assert.deepEqual(USERS.map((u) => u.role).sort(), ['admin', 'finance', 'ops', 'sales']);
});

test('usernames are found case-insensitively', () => {
  assert.equal(findUser('  NEHA ').role, 'sales');
  assert.equal(findUser('nobody'), undefined);
});
