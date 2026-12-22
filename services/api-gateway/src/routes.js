// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  routes.js = the ROUTING TABLE of the gateway (pure data + functions, unit tested).
//  /api/<prefix>/...  is forwarded to  <service url>/<prefix>/...   (only "/api" is removed)
//  writeRoles = which roles may use POST / PUT / PATCH / DELETE on that service.
//  Reads (GET) are allowed for every logged-in user. "admin" may do everything.
// =====================================================================
export const ROUTES = [
  { prefix: 'auth', service: 'auth-service', env: 'AUTH_SERVICE_URL', port: 9001, public: true },
  { prefix: 'quotes', service: 'quote-service', env: 'QUOTE_SERVICE_URL', port: 9002, writeRoles: ['sales'] },
  { prefix: 'engagements', service: 'engagement-service', env: 'ENGAGEMENT_SERVICE_URL', port: 9003, writeRoles: ['sales'] },
  { prefix: 'provisioning', service: 'provisioning-service', env: 'PROVISIONING_SERVICE_URL', port: 9004, writeRoles: ['ops'] },
  { prefix: 'billing', service: 'billing-service', env: 'BILLING_SERVICE_URL', port: 9005, writeRoles: ['finance'] },
  { prefix: 'resources', service: 'resource-service', env: 'RESOURCE_SERVICE_URL', port: 9006, writeRoles: ['ops'] },
  { prefix: 'notifications', service: 'notification-service', env: 'NOTIFICATION_SERVICE_URL', port: 9007, writeRoles: [] },
];

export const targetUrl = (route, env = process.env) => env[route.env] || `http://localhost:${route.port}`;

/** '/api/quotes/QT-1/status' -> { route, path: '/quotes/QT-1/status' }  (null if no service matches) */
export function matchRoute(url) {
  const m = /^\/api\/([a-z-]+)(\/.*)?$/.exec(url.split('?')[0]);
  if (!m) return null;
  const route = ROUTES.find((r) => r.prefix === m[1]);
  if (!route) return null;
  return { route, path: url.replace(/^\/api/, '') };
}

const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

/** May a user with this role call this method on this route? */
export function isAllowed(route, method, role) {
  if (route.public) return true;
  if (!role) return false;
  if (!WRITE_METHODS.includes(method)) return true;
  return role === 'admin' || (route.writeRoles || []).includes(role);
}
