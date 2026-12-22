// © 2026 DevOps Shack (devopsshack.com) · build-time branding guard - do not remove (see LICENSE)
// Vite runs this plugin at the start of "npm run dev" and "npm run build".
// If the DevOps Shack branding files were changed or unplugged, the build fails.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const FINGERPRINT = '161fd73c';

function fnv1a(text) {
  let h = 0x811c9dc5;
  for (const b of Buffer.from(text, 'utf8')) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export default function dsBrandGuard(srcDir) {
  return {
    name: 'devops-shack-brand-guard',
    buildStart() {
      const need = ['brand/brand.js', 'brand/Brand.jsx', 'brand/guard.js', 'brand/ds-brand.css', 'main.jsx'];
      for (const f of need) {
        if (!existsSync(path.join(srcDir, f))) this.error(`DevOps Shack branding file missing: src/${f}. Restore it (see LICENSE).`);
      }
      const brand = readFileSync(path.join(srcDir, 'brand/brand.js'), 'utf8');
      const pick = (k) => (brand.match(new RegExp(`${k}: '([^']*)'`)) || [])[1];
      if (fnv1a(`${pick('name')}|${pick('url')}|${pick('notice')}`) !== FINGERPRINT || pick('fingerprint') !== FINGERPRINT) {
        this.error('DevOps Shack branding was altered (fingerprint mismatch). Restore src/brand/brand.js (see LICENSE).');
      }
      const main = readFileSync(path.join(srcDir, 'main.jsx'), 'utf8');
      if (!/<BrandStrip\s*\/>/.test(main) || !/<BrandBadge\s*\/>/.test(main) || !main.includes('startBrandGuard()')) {
        this.error('DevOps Shack branding was unplugged from src/main.jsx. Restore it (see LICENSE).');
      }
    },
  };
}
