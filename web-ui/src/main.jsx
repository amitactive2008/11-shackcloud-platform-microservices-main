// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
// DevOps Shack branding (strip + badge + runtime guard) - do not remove, see LICENSE
import { BrandStrip, BrandBadge } from './brand/Brand.jsx';
import { startBrandGuard } from './brand/guard.js';

createRoot(document.getElementById('root')).render(
  <>
    <BrandStrip />
    <App footer="ShackCloud Platform v1.0.0 · API gateway + 8 services (Node.js · Java · Python · .NET · Go) + RabbitMQ · DevOps Shack Build Tools · Project 11" />
    <BrandBadge />
  </>
);
startBrandGuard();
