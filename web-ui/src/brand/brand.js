// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  DevOps Shack branding + integrity fingerprint. DO NOT EDIT.
//  © 2026 DevOps Shack (devopsshack.com) · see LICENSE in the repository root.
//  The fingerprint is checked at build time (vite.config.js) and at runtime
//  (guard.js). Changing or removing the branding stops the application.
// =====================================================================
export const BRAND = Object.freeze({
  name: 'DevOps Shack',
  url: 'https://devopsshack.com',
  notice: '© 2026 DevOps Shack (devopsshack.com). Created by Aditya Jaiswal for DevOps Shack training. Removing or altering this branding is not permitted.',
  fingerprint: '161fd73c',
  module: 'Build Tools Module',
  project: 'Project 11 · ShackCloud Platform',
});

/** FNV-1a 32-bit hash of a string's UTF-8 bytes (same algorithm in Java, Python and .NET). */
export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export const brandIntact = () => fnv1a(`${BRAND.name}|${BRAND.url}|${BRAND.notice}`) === BRAND.fingerprint;
