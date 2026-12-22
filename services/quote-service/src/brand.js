// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  brand.js = DevOps Shack branding + integrity check for the Node.js server. DO NOT EDIT.
//  © 2026 DevOps Shack (devopsshack.com) · see LICENSE in the repository root.
//  verifyBrand() runs before the server starts. If the branding below is changed,
//  the server refuses to start. Every HTTP response carries the DevOps Shack headers.
// =====================================================================
export const BRAND = Object.freeze({
  name: 'DevOps Shack',
  url: 'https://devopsshack.com',
  notice: '© 2026 DevOps Shack (devopsshack.com). Created by Aditya Jaiswal for DevOps Shack training. Removing or altering this branding is not permitted.',
  fingerprint: '161fd73c',
  project: 'Project 11 · ShackCloud Platform · quote-service',
});

export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (const b of Buffer.from(text, 'utf8')) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** Stops the process if the branding was altered. */
export function verifyBrand() {
  if (fnv1a(`${BRAND.name}|${BRAND.url}|${BRAND.notice}`) !== BRAND.fingerprint) {
    console.error('DevOps Shack branding was altered (fingerprint mismatch). Restore brand.js - see LICENSE.');
    process.exit(78);
  }
  console.log('\n  ∞ DevOps Shack · Build Tools Module · ' + BRAND.project);
  console.log('  ' + BRAND.notice + '\n');
}

/** Express middleware: DevOps Shack headers on every response. */
export function brandHeaders(_req, res, next) {
  res.set('X-Built-By', 'DevOps Shack (devopsshack.com)');
  res.set('X-DevOps-Shack-Project', BRAND.project.replace('·', '-'));   // headers must be ASCII
  res.set('X-DevOps-Shack-Fingerprint', BRAND.fingerprint);
  next();
}

/** GET /api/brand */
export const brandInfo = (_req, res) => res.json({ ...BRAND, intact: fnv1a(`${BRAND.name}|${BRAND.url}|${BRAND.notice}`) === BRAND.fingerprint });
