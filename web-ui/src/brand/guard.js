// © 2026 DevOps Shack (devopsshack.com) · runtime branding guard - do not remove (see LICENSE)
import { BRAND, brandIntact } from './brand.js';

function visible(id) {
  const el = document.getElementById(id);
  if (!el || !el.textContent.includes(BRAND.name)) return false;
  const s = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0.5 && r.width > 60 && r.height > 12;
}

function lock(reason) {
  document.body.innerHTML = `<div class="ds-lock"><div><h1>DevOps Shack branding was removed</h1>
    <p>This application is training material created by <b>DevOps Shack</b> (devopsshack.com).<br>
    It stops working when its branding is modified or hidden.</p><p style="opacity:.6">${reason}</p></div></div>`;
}

/** Checks the branding every 2 seconds and whenever the page changes. */
export function startBrandGuard() {
  console.log(`%c ${BRAND.name} %c ${BRAND.module} · ${BRAND.project} · ${BRAND.url}`,
    'background:#7c3aed;color:#fff;font-weight:700;padding:2px 6px;border-radius:4px', 'color:#22d3ee');
  console.log(BRAND.notice);
  const check = () => {
    if (!brandIntact()) return lock('Brand fingerprint mismatch');
    if (!visible('ds-brand-strip') || !visible('ds-brand-badge')) return lock('Brand elements missing or hidden');
  };
  setTimeout(check, 1500);
  setInterval(check, 2000);
  new MutationObserver(() => setTimeout(check, 50)).observe(document.body, { childList: true, subtree: true, attributes: true });
}
