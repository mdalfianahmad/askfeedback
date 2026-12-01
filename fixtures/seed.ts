// Seed rows built from fixtures/index.ts. Used two ways:
// - relay tests: seedAsOwner(db, fixture) binds these statements in beforeAll/beforeEach;
// - `npm run db:reset:local`: fixtures/db-reset-local.ts renders them into fixtures/seed.sql.
import { formatDate } from '../packages/shared/src/time.ts';
import { CLASS_CODE, EVENT_CODE, KEY_NORMALISED, eventQuestions, homeItems } from './index.ts';
import type { FixtureHomeItem, FixtureQuestion } from './index.ts';

export type SqlValue = string | number | null;
export interface SeedStatement {
  sql: string;
  params: SqlValue[];
}
export interface SeedFixture {
  name: string;
  statements: SeedStatement[];
}

/** SC-2: sha256(KEY_NORMALISED) as lowercase hex. A relay test recomputes it. */
export const KEY_HASH = '4340ffe648e1fbb388e4d042a549b66482d1b81bd217e9e99b5cb8a444c03a7d';
export { KEY_NORMALISED };

const DAY = 24 * 60 * 60 * 1000;
const SITTING_LENGTH = 90 * 60 * 1000;
const CREATED_BASE = Date.parse('2026-09-01T02:00:00Z');

function insert(table: string, row: Record<string, SqlValue>): SeedStatement {
  const cols = Object.keys(row);
  return {
    sql: `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    params: cols.map((c) => row[c] ?? null),
  };
}

/** The one workspace, keyed by the PRD fixture key. */
export function workspaceFixture(createdAt = CREATED_BASE): SeedFixture {
  return { name: 'workspace', statements: [insert('workspace', { id: 1, key_hash: KEY_HASH, created_at: createdAt, rotated_at: null })] };
}

/** Ids are `<prefix>_<20 lowercase base-32>`; fixtures pad the item code with zeros. */
const fixtureId = (prefix: string, stem: string, n: number) => `${prefix}_${(stem.toLowerCase() + '0'.repeat(20)).slice(0, 19)}${n}`;

function questionsFor(item: FixtureHomeItem): FixtureQuestion[] {
  if (item.kind !== 'event' || item.questionCount === 0) return [];
  if (item.code === EVENT_CODE) return [...eventQuestions];
  // Other events reuse the B5 question texts with their own ids (board B1 shows counts only).
  return eventQuestions
    .slice(0, Math.min(item.questionCount, eventQuestions.length))
    .map((q, i) => ({ ...q, id: fixtureId('fq', item.code, i + 1) }));
}

function itemStatements(item: FixtureHomeItem, index: number): SeedStatement[] {
  const createdAt = CREATED_BASE + index * DAY;
  const questions = questionsFor(item);
  const out: SeedStatement[] = [
    insert('items', {
      id: item.id,
      kind: item.kind,
      name: item.name,
      code: item.code,
      form_title: item.kind === 'event' ? item.name : null,
      form_description: item.kind === 'event' ? '' : null,
      form_version: 1,
      spreadsheet_id: `fake-sheet-${item.code.toLowerCase()}`,
      spreadsheet_url: `https://docs.google.com/spreadsheets/d/fake-sheet-${item.code.toLowerCase()}/edit`,
      spreadsheet_state: 'ready',
      flush_lease_until: null,
      archived_at: item.archived ? createdAt : null,
      deleted_at: null,
      created_at: createdAt,
      updated_at: createdAt,
    }),
  ];
  questions.forEach((q, position) =>
    out.push(
      insert('form_questions', {
        id: q.id,
        item_id: item.id,
        position,
        text: q.text,
        type: q.type,
        required: q.required ? 1 : 0,
        options_json: JSON.stringify(q.options),
      }),
    ),
  );
  const s = item.sittingsCount;
  if (s === 0 || item.lastRunAt === null) return out;
  const base = Math.floor(item.submissionsCount / s);
  const extra = item.submissionsCount % s;
  for (let i = 0; i < s; i++) {
    const startedAt = item.lastRunAt - (s - 1 - i) * 7 * DAY;
    const isOpen = item.status === 'open' && i === s - 1;
    const count = base + (i < extra ? 1 : 0);
    out.push(
      insert('sittings', {
        id: fixtureId('st', item.code, i + 1),
        item_id: item.id,
        started_at: startedAt,
        stopped_at: isOpen ? null : startedAt + SITTING_LENGTH,
        stop_reason: isOpen ? null : 'host',
        tab_title: formatDate(startedAt),
        sheet_id: 1000 + i,
        name_snapshot: item.name,
        questions_snapshot_json: item.kind === 'event' ? JSON.stringify(questions) : null,
        form_version: 1,
        next_row: 2 + count,
        submission_count: count,
      }),
    );
  }
  return out;
}

/** The six B1 Home items with their sittings and the B5 event form; includes CLASS_CODE and EVENT_CODE. */
export function homeFixture(): SeedFixture {
  return { name: 'home', statements: homeItems.flatMap((item, i) => itemStatements(item, i)) };
}

/** Everything `npm run db:reset:local` loads. */
export function localSeed(): SeedFixture {
  return { name: 'local', statements: [...workspaceFixture().statements, ...homeFixture().statements] };
}

function literal(v: SqlValue): string {
  if (v === null) return 'NULL';
  if (typeof v === 'number') return String(v);
  return `'${v.replace(/'/g, "''")}'`;
}

/** Render statements as a plain SQL file (no bound parameters). */
export function toSqlText(fixture: SeedFixture): string {
  const lines = fixture.statements.map((s) => {
    let i = 0;
    return `${s.sql.replace(/\?/g, () => literal(s.params[i++] ?? null))};`;
  });
  return `-- Generated by fixtures/db-reset-local.ts from fixtures/index.ts. Do not edit by hand.\n${lines.join('\n')}\n`;
}

export { CLASS_CODE, EVENT_CODE };
