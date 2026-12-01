// Test helpers for the Home, item and banner tests: a stub relay that answers /api/items and /api/status from
// the shared board-B1 fixtures. Not production code.
import { homeItems, type FixtureHomeItem } from '../../../../fixtures/index.ts';
import { STATUS_OK, errorBody, type FetchHandler, type FetchReply } from '../test/harness.tsx';

export const items = homeItems;

export function toApi(i: FixtureHomeItem, over: Partial<Record<string, unknown>> = {}) {
  return {
    id: i.id,
    kind: i.kind,
    name: i.name,
    code: i.code,
    status: i.status,
    archived: i.archived,
    sittingsCount: i.sittingsCount,
    submissionsCount: i.submissionsCount,
    questionCount: i.questionCount,
    lastRunAt: i.lastRunAt,
    spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/secret-sheet-id',
    spreadsheetState: 'ready',
    createdAt: Date.parse('2026-10-01T00:00:00Z'),
    ...over,
  };
}

export interface RelayState {
  items: ReturnType<typeof toApi>[];
  archived: ReturnType<typeof toApi>[];
  status: Extract<FetchReply, { status: number }>;
  /** Called first for every request; return a reply to override. */
  before?: (req: Parameters<FetchHandler>[0]) => FetchReply | undefined;
}

export function relayState(over: Partial<RelayState> = {}): RelayState {
  return { items: items.map((i) => toApi(i)), archived: [], status: STATUS_OK, ...over };
}

export function googleStatus(state: string, pendingWrites = 0, lastSuccessAt: string | null = null): RelayState['status'] {
  return {
    status: 200,
    body: { publicBaseUrl: 'http://localhost:8787', google: { state, lastError: null, lastSuccessAt }, pendingWrites, serverTime: '2026-12-01T11:30:00Z' },
  };
}

export function relay(state: RelayState): FetchHandler {
  return (req) => {
    const early = state.before?.(req);
    if (early) return early;
    const path = req.path.split('?')[0]!;
    if (path === '/api/items' && req.method === 'GET') {
      const archived = req.path.includes('archived=1');
      return { status: 200, body: { items: archived ? state.archived : state.items, archivedCount: state.archived.length } };
    }
    if (path === '/api/status') return state.status;
    // Item screens poll the live feed (S8); the default answer is a class that never ran.
    if (/^\/api\/items\/[^/]+\/live$/.test(path))
      return { status: 200, body: { open: false, sitting: null, count: 0, lastAt: null, questions: [], hiddenIds: [], cursor: 0, pendingWrites: 0, google: { state: 'fake', lastError: null, lastSuccessAt: null } } };
    const one = /^\/api\/items\/([^/]+)$/.exec(path);
    if (one) {
      const all = [...state.items, ...state.archived];
      const found = all.find((i) => i.id === one[1]);
      if (!found) return { status: 404, body: errorBody('NOT_FOUND', 'That class or event was not found.') };
      if (req.method === 'GET') return { status: 200, body: found };
      if (req.method === 'DELETE') {
        state.items = state.items.filter((i) => i.id !== found.id);
        state.archived = state.archived.filter((i) => i.id !== found.id);
        return { status: 204 };
      }
      if (req.method === 'PATCH') {
        const patch = req.body as { name?: string; archived?: boolean };
        const next = { ...found, ...patch };
        state.items = state.items.filter((i) => i.id !== found.id);
        state.archived = state.archived.filter((i) => i.id !== found.id);
        (next.archived ? state.archived : state.items).push(next);
        return { status: 200, body: next };
      }
      return { status: 200, body: found };
    }
    return { status: 200, body: { ok: true } };
  };
}
