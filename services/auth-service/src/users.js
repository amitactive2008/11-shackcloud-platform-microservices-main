// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  users.js = the demo user directory + password and lock-out rules (pure functions).
//  In a company this would be an identity provider (Azure AD / Okta / Keycloak).
//  Passwords are never stored: only a salted scrypt HASH of each password.
// =====================================================================
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

export const MAX_FAILED_LOGINS = 5;      // after 5 wrong passwords ...
export const LOCK_SECONDS = 300;         // ... the account is locked for 5 minutes

export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = scryptSync(password, salt, 32);
  return timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}

export const isLocked = (failedAttempts) => failedAttempts >= MAX_FAILED_LOGINS;

// Demo accounts - every password is "shack123". Roles decide what the gateway lets each user change.
const DEMO_PASSWORD = hashPassword('shack123', 'devopsshack-demo-salt');
export const USERS = [
  { username: 'neha', name: 'Neha Kapoor', role: 'sales', title: 'Sales executive', password: DEMO_PASSWORD },
  { username: 'ravi', name: 'Ravi Kumar', role: 'ops', title: 'Platform operations engineer', password: DEMO_PASSWORD },
  { username: 'anita', name: 'Anita Desai', role: 'finance', title: 'Finance manager', password: DEMO_PASSWORD },
  { username: 'admin', name: 'Platform Admin', role: 'admin', title: 'Administrator (all roles)', password: DEMO_PASSWORD },
];

export const findUser = (username) => USERS.find((u) => u.username === String(username || '').toLowerCase().trim());
