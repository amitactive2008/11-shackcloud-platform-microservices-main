// © 2026 DevOps Shack (devopsshack.com) · Build Tools Module · branding component - do not remove (see LICENSE)
import React from 'react';
import { BRAND } from './brand.js';
import './ds-brand.css';

export function BrandStrip() {
  return (
    <div id="ds-brand-strip" className="ds-strip" data-ds-brand={BRAND.fingerprint}>
      <span className="ds-mark">∞</span>
      <span className="ds-name">{BRAND.name}</span>
      <span className="ds-sep">|</span>
      <span>{BRAND.module} · {BRAND.project}</span>
      <a href={BRAND.url} target="_blank" rel="noreferrer">devopsshack.com</a>
      <span className="ds-own">Training project © 2026 DevOps Shack · Created by Aditya Jaiswal</span>
    </div>
  );
}

export function BrandBadge() {
  return (
    <a id="ds-brand-badge" className="ds-badge" href={BRAND.url} target="_blank" rel="noreferrer" data-ds-brand={BRAND.fingerprint}>
      <i>∞</i>Built by <b>{BRAND.name}</b>
    </a>
  );
}
