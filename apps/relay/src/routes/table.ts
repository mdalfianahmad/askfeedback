// The host route table (US-005-AC1). Every host route is a row here and is registered behind
// requireKey; a route registered any other way is a defect (the enumeration test catches it).
import type { Hono } from 'hono';
import { requireKey } from '../auth.ts';
import type { AppEnv } from '../env.ts';
import { formRoutes } from './form.ts';
import { itemRoutes } from './items.ts';
import { liveRoutes } from './live.ts';
import { sessionRoutes } from './session.ts';
import { statusRoutes } from './status.ts';
import type { HostRoute } from './types.ts';
import { workspaceRoutes } from './workspace.ts';

export const hostRoutes: readonly HostRoute[] = [...workspaceRoutes, ...statusRoutes, ...itemRoutes, ...sessionRoutes, ...formRoutes, ...liveRoutes];

export function registerHostRoutes(app: Hono<AppEnv>): void {
  for (const r of hostRoutes) app.on(r.method, r.path, requireKey, r.handler);
}
