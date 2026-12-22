// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// Frontend BUILD TOOL config (Vite).
//   npm run dev     -> developer server on http://localhost:3011 with hot reload
//   npm run build   -> production bundle in ./dist (static files any web server can serve)
// Every /api/... call is forwarded to the api-gateway (port 9000) - the browser never talks to a service directly.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import dsBrandGuard from './brand-guard.js';   // DevOps Shack branding check - do not remove (see LICENSE)

const GATEWAY_URL = process.env.GATEWAY_URL || 'http://localhost:9000';

export default defineConfig({
  plugins: [react(), dsBrandGuard(fileURLToPath(new URL('./src', import.meta.url)))],
  server: { port: 3011, host: true, proxy: { '/api': GATEWAY_URL } },
  preview: { port: 3011, host: true, proxy: { '/api': GATEWAY_URL } },
});
