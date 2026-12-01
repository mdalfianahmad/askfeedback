// Screen routes. Navigation is in-memory state: nothing (least of all the key) goes into the URL.
export type Route =
  | { name: 'loading' }
  | { name: 'connect' }
  | { name: 'home' }
  | { name: 'settings' }
  | { name: 'class'; itemId: string }
  | { name: 'builder'; itemId: string }
  | { name: 'event'; itemId: string };

export type ItemRoute = Extract<Route, { itemId: string }>;

export function isItemRoute(r: Route): r is ItemRoute {
  return 'itemId' in r;
}

/**
 * Hook for US-018-AC4 (S7): an item route whose item is not in the known list goes Home.
 * `knownIds` undefined means "not loaded yet": keep the route.
 */
export function resolveItemRoute(route: Route, knownIds?: ReadonlySet<string>): Route {
  if (!isItemRoute(route) || !knownIds) return route;
  return knownIds.has(route.itemId) ? route : { name: 'home' };
}
