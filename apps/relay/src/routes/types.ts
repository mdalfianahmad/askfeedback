import type { Context } from 'hono';
import type { AppEnv } from '../env.ts';

export type HostMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** One row of the host route table (US-005-AC1). Every row is registered behind requireKey. */
export interface HostRoute {
  method: HostMethod;
  path: string;
  handler: (c: Context<AppEnv>) => Response | Promise<Response>;
}
