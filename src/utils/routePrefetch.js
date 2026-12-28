// ============================================================================
// AUTRAIL Route Chunk Prefetcher
// Preloads lazy-loaded page bundles on sidebar hover/focus and browser idle
// so page transitions feel instantaneous.
// ============================================================================

const routeLoaders = {
  '/overview': () => import('../pages/Dashboard'),
  '/vehicles': () => import('../pages/Vehicles'),
  '/tracking': () => import('../pages/Tracking'),
  '/geofencing': () => import('../pages/Geofencing'),
  '/analytics': () => import('../pages/Analytics'),
  '/maintenance': () => import('../pages/Maintenance'),
  '/drivers': () => import('../pages/Drivers'),
  '/reports': () => import('../pages/Reports'),
  '/routes': () => import('../pages/RoutesPage'),
  '/fuel': () => import('../pages/Fuel'),
  '/trips': () => import('../pages/Trips'),
  '/driver': () => import('../pages/DriverPortal'),
  '/profile': () => import('../pages/Profile'),
  '/users': () => import('../pages/UserManagement'),
  '/rbac': () => import('../pages/RoleManagement'),
  '/audit-logs': () => import('../pages/AuditLogs'),
  '/settings': () => import('../pages/Settings'),
};

const prefetched = new Set();

/**
 * Prefetch a route's JS/CSS chunk once if a loader exists.
 * @param {string} path
 */
export function prefetchRoute(path) {
  if (!path) return;
  const basePath = path.split('?')[0];
  if (prefetched.has(basePath)) return;

  const loader = routeLoaders[basePath];
  if (!loader) return;

  prefetched.add(basePath);
  loader().catch(() => {
    prefetched.delete(basePath);
  });
}

/**
 * Gently prefetch the most-visited fleet routes when the browser is idle.
 */
export function prefetchCoreRoutes() {
  const corePaths = ['/overview', '/vehicles', '/tracking', '/trips'];
  const run = () => {
    corePaths.forEach((p, idx) => {
      setTimeout(() => prefetchRoute(p), idx * 250);
    });
  };

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(run, { timeout: 2500 });
  } else {
    setTimeout(run, 1500);
  }
}
