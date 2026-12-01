// The flush engine: per item, jobs in order (create spreadsheet, rename, ensure tab), then rows of
// each sitting at their fixed row numbers (US-065..US-072). Every Google call goes through the
// SC-12 driver; every failure is a SheetsError and leaves the work queued.
import type { FormQuestionData, ItemKind } from '@askfeedback/shared';
import { sheetHeader } from '@askfeedback/shared';
import { clockFrom } from '../clock.ts';
import type { Env } from '../env.ts';
import { testHooks } from '../env.ts';
import { snapshotQuestions } from '../sittings.ts';
import { SheetsError } from './driver.ts';
import type { SheetsDriver, TabRef } from './driver.ts';
import { rowValues } from './rows.ts';
import { driverFor } from './select.ts';
import { probeDue, readGoogle, recordFailure, recordProbe, recordSuccess, redact } from './state.ts';

/**
 * US-069-AC3: rows per writeRows call ("up to 200"). Owner decision S4: 50, because a 200-row
 * flush measured 19.9-33.1 ms sampled CPU in local wrangler dev against the free plan's 10 ms.
 */
export const BATCH_ROWS = 50;
/** Batches one flush writes per sitting before leaving the rest to the next flush. */
const MAX_BATCHES = 5;
/** US-069-AC2: one flush per item, for at most this long. */
export const LEASE_MS = 30_000;
/** US-069-AC3: how long a submission's flush waits for others arriving with it. */
export const COALESCE_MS = 1_000;
/** A coalescing flush goes round again for rows that arrived while it held the lease, at most this often. */
const MAX_ROUNDS = 3;
/** US-069-AC8: items per cron run (free plan: 50 outbound requests per invocation). */
export const CRON_ITEMS = 10;
/** kv key of the cached Drive folder id (US-065-AC2). */
export const FOLDER_KEY = 'drive.folder_id';
const DEFAULT_FOLDER = 'Ask & Feedback';

/** US-069-AC4: min(15 s × 2^(attempts − 1), 30 min), for the attempt count after the failure. */
export function backoffMs(attempts: number): number {
  return Math.min(15_000 * 2 ** Math.max(0, attempts - 1), 30 * 60_000);
}
/** The same rule in SQL, on the attempt count before the failure. */
const BACKOFF_SQL = 'MIN(15000 * (1 << MIN(attempts, 20)), 1800000)';

export interface FlushOptions {
  /** Wait briefly before writing so submissions arriving together share one writeRows (US-069-AC3). */
  coalesce?: boolean;
}

interface ItemRow {
  id: string;
  kind: ItemKind;
  name: string;
  spreadsheet_id: string | null;
  spreadsheet_state: 'pending' | 'ready' | 'missing';
}

interface JobRow {
  id: string;
  kind: 'create_spreadsheet' | 'rename_spreadsheet' | 'ensure_tab';
  sitting_id: string | null;
  next_attempt_at: number | null;
}

interface SittingRow {
  id: string;
  tab_title: string;
  sheet_id: number | null;
  name_snapshot: string;
  questions_snapshot_json: string | null;
}

interface SubmissionRow {
  seq: number;
  row_number: number;
  received_at: number;
  payload_json: string;
}

/** What a step tells the item loop: carry on, or stop this item for now; `more` = another batch waits. */
type Step = 'next' | 'stop' | 'more';

class ItemFlush {
  readonly db: D1Database;
  /** Set once this flush has applied the current name; later rename jobs are already covered. */
  private named = false;
  /** True once this flush wrote anything. */
  progressed = false;
  /** True once any Google call succeeded (recorded in google_state at the end). */
  private googleOk = false;

  constructor(
    readonly env: Env,
    readonly driver: SheetsDriver,
    readonly now: number,
  ) {
    this.db = env.DB;
  }

  async run(itemId: string): Promise<void> {
    const item = await this.db
      .prepare('SELECT id, kind, name, spreadsheet_id, spreadsheet_state FROM items WHERE id = ?')
      .bind(itemId)
      .first<ItemRow>();
    if (!item || item.spreadsheet_state === 'missing') return;
    try {
      if ((await this.jobs(item)) === 'stop') return;
      await this.rows(item);
    } finally {
      if (this.googleOk) await recordSuccess(this.db, this.now).run();
    }
  }

  // ---- jobs ----

  private async jobs(item: ItemRow): Promise<Step> {
    const jobs = (
      await this.db
        .prepare(
          `SELECT id, kind, sitting_id, next_attempt_at FROM sheet_jobs WHERE item_id = ? AND status = 'pending'
           ORDER BY CASE kind WHEN 'create_spreadsheet' THEN 0 WHEN 'rename_spreadsheet' THEN 1 ELSE 2 END, created_at, id`,
        )
        .bind(item.id)
        .all<JobRow>()
    ).results;
    for (const job of jobs) {
      // Order matters: a job still backing off holds the ones after it.
      if (job.next_attempt_at !== null && job.next_attempt_at > this.now) return 'stop';
      let step: Step;
      try {
        step = await this.job(item, job);
      } catch (err) {
        if (!(err instanceof SheetsError)) throw err;
        await this.failed(err);
        // US-070-AC1: access is gone; the job stays due for after the reconnect.
        if (err.kind === 'auth') return 'stop';
        if (err.kind === 'not_found' && job.kind === 'create_spreadsheet') {
          // The Drive folder went away, not a spreadsheet: find or make it again next time.
          await this.db.prepare('DELETE FROM kv WHERE key = ?').bind(FOLDER_KEY).run();
        } else if (err.kind === 'not_found') {
          await this.missing(item);
          return 'stop';
        }
        await this.jobFailed(job, err);
        return 'stop';
      }
      if (step === 'stop') return 'stop';
    }
    return 'next';
  }

  private done(jobId: string): D1PreparedStatement {
    return this.db.prepare(`UPDATE sheet_jobs SET status = 'done', last_error = NULL WHERE id = ?`).bind(jobId);
  }

  private async job(item: ItemRow, job: JobRow): Promise<Step> {
    if (job.kind === 'create_spreadsheet') {
      // US-065-AC4: never a second spreadsheet.
      if (item.spreadsheet_id) {
        await this.done(job.id).run();
        return 'next';
      }
      const folderId = await this.folder();
      // US-072-AC2: creation uses the item's current name.
      const current = await this.db.prepare('SELECT name FROM items WHERE id = ?').bind(item.id).first<{ name: string }>();
      const made = await this.driver.createSpreadsheet(current?.name ?? item.name, folderId);
      await this.db.batch([
        this.db
          .prepare(`UPDATE items SET spreadsheet_id = ?, spreadsheet_url = ?, spreadsheet_state = 'ready' WHERE id = ?`)
          .bind(made.spreadsheetId, made.url, item.id),
        this.done(job.id),
        this.renamesCovered(item.id),
      ]);
      this.named = true;
      item.spreadsheet_id = made.spreadsheetId;
      item.spreadsheet_state = 'ready';
      await this.succeeded();
      return 'next';
    }

    if (job.kind === 'rename_spreadsheet') {
      // US-072-AC2: nothing to rename yet (creation will use the current name), or this flush
      // already applied the current name.
      if (!item.spreadsheet_id || this.named) {
        await this.done(job.id).run();
        return 'next';
      }
      const current = await this.db.prepare('SELECT name FROM items WHERE id = ?').bind(item.id).first<{ name: string }>();
      await this.driver.renameSpreadsheet(item.spreadsheet_id, current!.name);
      await this.db.batch([this.done(job.id), this.renamesCovered(item.id)]);
      this.named = true;
      await this.succeeded();
      return 'next';
    }

    // ensure_tab. US-066-AC2: wait for the spreadsheet, without counting an attempt.
    if (!item.spreadsheet_id) return 'stop';
    const sitting = await this.sitting(job.sitting_id ?? '');
    if (!sitting || sitting.sheet_id !== null) {
      // US-066-AC3: the tab exists already.
      await this.done(job.id).run();
      return 'next';
    }
    const tab = await this.driver.ensureTab(item.spreadsheet_id, sitting.tab_title, header(item.kind, sitting));
    await this.db.batch([this.db.prepare('UPDATE sittings SET sheet_id = ?, tab_title = ? WHERE id = ?').bind(tab.sheetId, tab.title, sitting.id), this.done(job.id)]);
    await this.succeeded();
    return 'next';
  }

  /** The current name covers every rename queued so far. */
  private renamesCovered(itemId: string): D1PreparedStatement {
    return this.db
      .prepare(`UPDATE sheet_jobs SET status = 'done', last_error = NULL WHERE item_id = ? AND kind = 'rename_spreadsheet' AND status = 'pending' AND created_at <= ?`)
      .bind(itemId, this.now);
  }

  private async folder(): Promise<string> {
    const cached = await this.db.prepare('SELECT value FROM kv WHERE key = ?').bind(FOLDER_KEY).first<{ value: string }>();
    if (cached) return cached.value;
    const { folderId } = await this.driver.ensureFolder(this.env.DRIVE_FOLDER_NAME || DEFAULT_FOLDER);
    await this.db
      .prepare('INSERT INTO kv (key, value, expires_at) VALUES (?, ?, NULL) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
      .bind(FOLDER_KEY, folderId)
      .run();
    return folderId;
  }

  private async jobFailed(job: JobRow, err: SheetsError): Promise<void> {
    await this.db
      .prepare(`UPDATE sheet_jobs SET attempts = attempts + 1, next_attempt_at = ? + ${BACKOFF_SQL}, last_error = ? WHERE id = ?`)
      .bind(this.now, redact(err.message, this.env), job.id)
      .run();
  }

  // ---- rows ----

  private sitting(id: string): Promise<SittingRow | null> {
    return this.db
      .prepare('SELECT id, tab_title, sheet_id, name_snapshot, questions_snapshot_json FROM sittings WHERE id = ?')
      .bind(id)
      .first<SittingRow>();
  }

  private async rows(item: ItemRow): Promise<void> {
    if (!item.spreadsheet_id) return;
    // Sittings with pending rows, oldest first. A sitting whose rows are backing off waits whole.
    const sittings = (
      await this.db
        .prepare(
          `SELECT s.id, s.tab_title, s.sheet_id, s.name_snapshot, s.questions_snapshot_json FROM sittings s
           WHERE s.item_id = ? AND s.sheet_id IS NOT NULL
             AND EXISTS (SELECT 1 FROM submissions u WHERE u.sitting_id = s.id AND u.sheet_status = 'pending')
             AND NOT EXISTS (SELECT 1 FROM submissions u WHERE u.sitting_id = s.id AND u.sheet_status = 'pending' AND u.next_attempt_at > ?)
           ORDER BY s.started_at, s.id`,
        )
        .bind(item.id, this.now)
        .all<SittingRow>()
    ).results;
    for (const sitting of sittings) {
      for (let batch = 0; batch < MAX_BATCHES; batch++) {
        const step = await this.writeSitting(item, sitting);
        if (step === 'stop') return;
        if (step === 'next') break;
      }
    }
  }

  private async writeSitting(item: ItemRow, sitting: SittingRow): Promise<Step> {
    const subs = (
      await this.db
        .prepare(`SELECT seq, row_number, received_at, payload_json FROM submissions WHERE sitting_id = ? AND sheet_status = 'pending' ORDER BY row_number LIMIT ?`)
        .bind(sitting.id, BATCH_ROWS)
        .all<SubmissionRow>()
    ).results;
    if (subs.length === 0) return 'next';
    const questions = snapshotQuestions(sitting);
    const rows = subs.map((s) => ({
      rowNumber: s.row_number,
      values: rowValues({ kind: item.kind, nameSnapshot: sitting.name_snapshot, questions, receivedAt: s.received_at, payloadJson: s.payload_json }),
    }));
    const tab: TabRef = { sheetId: sitting.sheet_id!, title: sitting.tab_title };
    const last = subs.at(-1)!;
    try {
      try {
        await this.driver.writeRows(item.spreadsheet_id!, tab, rows);
      } catch (err) {
        if (!(err instanceof SheetsError) || err.kind !== 'tab_missing') throw err;
        // US-071-AC1/AC2: find the tab again by its sheetId, or recreate it, then retry once.
        const again = await this.findTab(item, sitting);
        await this.driver.writeRows(item.spreadsheet_id!, again, rows);
      }
    } catch (err) {
      if (!(err instanceof SheetsError)) throw err;
      await this.failed(err);
      // US-070-AC1: access is gone; the rows stay due for after the reconnect.
      if (err.kind === 'auth') return 'stop';
      if (err.kind === 'not_found') {
        await this.missing(item);
        return 'stop';
      }
      await this.rowsFailed(sitting.id, last, err);
      return 'stop';
    }
    // The batch is every pending row of the sitting up to the last one written: rows are numbered
    // in arrival order, so a row that arrived meanwhile has a higher number.
    await this.db
      .prepare(
        `UPDATE submissions SET sheet_status = 'written', written_at = ?, last_error = NULL
         WHERE sitting_id = ? AND sheet_status = 'pending' AND row_number <= ? AND seq <= ?`,
      )
      .bind(this.now, sitting.id, last.row_number, Math.max(...subs.map((s) => s.seq)))
      .run();
    this.progressed = true;
    await this.succeeded();
    return subs.length === BATCH_ROWS ? 'more' : 'next';
  }

  /** The tab renamed by hand (new title stored), or, when it is gone, recreated with the stored title. */
  private async findTab(item: ItemRow, sitting: SittingRow): Promise<TabRef> {
    const title = await this.driver.findTabTitle(item.spreadsheet_id!, sitting.sheet_id!);
    if (title !== null) {
      await this.db.prepare('UPDATE sittings SET tab_title = ? WHERE id = ?').bind(title, sitting.id).run();
      sitting.tab_title = title;
      return { sheetId: sitting.sheet_id!, title };
    }
    const tab = await this.driver.ensureTab(item.spreadsheet_id!, sitting.tab_title, header(item.kind, sitting));
    await this.db.prepare('UPDATE sittings SET sheet_id = ?, tab_title = ? WHERE id = ?').bind(tab.sheetId, tab.title, sitting.id).run();
    sitting.sheet_id = tab.sheetId;
    sitting.tab_title = tab.title;
    return tab;
  }

  /** US-071-AC3: the spreadsheet is gone or inaccessible; the item's work waits, queued. */
  private async missing(item: ItemRow): Promise<void> {
    await this.db.prepare(`UPDATE items SET spreadsheet_state = 'missing' WHERE id = ?`).bind(item.id).run();
    item.spreadsheet_state = 'missing';
  }

  private async rowsFailed(sittingId: string, last: SubmissionRow, err: SheetsError): Promise<void> {
    await this.db
      .prepare(
        `UPDATE submissions SET attempts = attempts + 1, next_attempt_at = ? + ${BACKOFF_SQL}, last_error = ?
         WHERE sitting_id = ? AND sheet_status = 'pending' AND row_number <= ?`,
      )
      .bind(this.now, redact(err.message, this.env), sittingId, last.row_number)
      .run();
  }

  // ---- google_state ----

  private async succeeded(): Promise<void> {
    this.googleOk = true;
  }

  private async failed(err: SheetsError): Promise<void> {
    this.googleOk = false;
    await recordFailure(this.db, this.env, err, this.now).run();
  }
}

function header(kind: ItemKind, sitting: Pick<SittingRow, 'questions_snapshot_json'>): string[] {
  const questions: FormQuestionData[] = snapshotQuestions(sitting);
  return sheetHeader(kind, questions);
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Due pending rows of the item (none backing off in their sitting). */
async function hasDueRows(db: D1Database, itemId: string, now: number): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS x FROM submissions u WHERE u.item_id = ? AND u.sheet_status = 'pending'
         AND NOT EXISTS (SELECT 1 FROM submissions o WHERE o.sitting_id = u.sitting_id AND o.sheet_status = 'pending' AND o.next_attempt_at > ?)
       LIMIT 1`,
    )
    .bind(itemId, now)
    .first();
  return row !== null;
}

/**
 * Flushes one item under its lease (US-069-AC2). A second flush that finds the lease held leaves
 * at once, without calling Google. With `coalesce`, the holder first waits COALESCE_MS so rows
 * arriving together go out in one writeRows (US-069-AC3), then goes round again for rows that
 * arrived while it held the lease.
 */
export async function flushItem(env: Env, itemId: string, opts: FlushOptions = {}): Promise<void> {
  const clock = clockFrom(env);
  const driver = driverFor(env, clock);
  if (!driver) return;
  const db = env.DB;
  // US-070-AC1: while access is gone, only the cron's probe calls Google.
  if ((await readGoogle(db))?.state === 'needs_reconnect') return;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const takenAt = clock.now();
    const leaseUntil = takenAt + LEASE_MS;
    const lease = await db
      .prepare('UPDATE items SET flush_lease_until = ? WHERE id = ? AND (flush_lease_until IS NULL OR flush_lease_until <= ?)')
      .bind(leaseUntil, itemId, takenAt)
      .run();
    if (lease.meta.changes !== 1) return;
    let progressed = false;
    try {
      if (opts.coalesce && round === 0) await (testHooks(env).sleep ?? realSleep)(COALESCE_MS);
      const flush = new ItemFlush(env, driver, clock.now());
      await flush.run(itemId);
      progressed = flush.progressed;
    } finally {
      await db.prepare('UPDATE items SET flush_lease_until = NULL WHERE id = ? AND flush_lease_until = ?').bind(itemId, leaseUntil).run();
    }
    if (!opts.coalesce || !progressed || !(await hasDueRows(db, itemId, clock.now()))) return;
  }
}

/**
 * Items with work the flush can do now, oldest due first. This mirrors the flush order: an item
 * with pending jobs is due when its first job (create, rename, ensure tab) is; otherwise when the
 * rows of one of its sittings with a tab are (none of them backing off). Rows still waiting for a
 * tab, and items whose spreadsheet is missing (US-071-AC3), take no slot.
 */
const DUE_ITEMS_SQL = `
  WITH first_job AS (
    SELECT j.item_id, COALESCE(j.next_attempt_at, 0) AS due FROM sheet_jobs j
    WHERE j.status = 'pending' AND j.id = (
      SELECT k.id FROM sheet_jobs k WHERE k.item_id = j.item_id AND k.status = 'pending'
      ORDER BY CASE k.kind WHEN 'create_spreadsheet' THEN 0 WHEN 'rename_spreadsheet' THEN 1 ELSE 2 END, k.created_at, k.id
      LIMIT 1)
  ),
  sitting_due AS (
    SELECT u.item_id, MAX(COALESCE(u.next_attempt_at, 0)) AS due
    FROM submissions u JOIN sittings s ON s.id = u.sitting_id
    WHERE u.sheet_status = 'pending' AND s.sheet_id IS NOT NULL
    GROUP BY u.sitting_id
  ),
  item_due AS (
    SELECT i.id AS item_id,
           CASE WHEN f.item_id IS NOT NULL THEN f.due ELSE (SELECT MIN(d.due) FROM sitting_due d WHERE d.item_id = i.id) END AS due
    FROM items i LEFT JOIN first_job f ON f.item_id = i.id
    WHERE i.spreadsheet_state <> 'missing'
  )
  SELECT item_id FROM item_due WHERE due IS NOT NULL AND due <= ? ORDER BY due, item_id LIMIT ?`;

/** US-070-AC3 / US-090: a refreshToken call; success means "ok", failure is handled as US-070. */
export async function probe(env: Env, driver: SheetsDriver, now: number): Promise<boolean> {
  await recordProbe(env.DB, now).run();
  try {
    await driver.refreshToken();
  } catch (err) {
    if (!(err instanceof SheetsError)) throw err;
    await recordFailure(env.DB, env, err, now).run();
    console.error(`google probe failed: ${err.kind}`);
    return false;
  }
  await recordSuccess(env.DB, now).run();
  return true;
}

/** The every-minute cron's Google work: up to CRON_ITEMS due items, oldest due first (US-069-AC4, AC8). */
export async function runSheetsCron(env: Env, now: number): Promise<void> {
  const driver = driverFor(env, clockFrom(env));
  if (!driver) return; // US-088-AC2: settings missing; the status says so
  const google = await readGoogle(env.DB);
  if (google?.state === 'needs_reconnect') {
    // US-070-AC1/AC3: one refreshToken probe every 10 minutes; rows flush on the next run.
    if (probeDue(google, now)) await probe(env, driver, now);
    return;
  }
  const due = (await env.DB.prepare(DUE_ITEMS_SQL).bind(now, CRON_ITEMS).all<{ item_id: string }>()).results;
  for (const { item_id } of due) {
    try {
      await flushItem(env, item_id);
    } catch (err) {
      // One item's failure never stops the others. Error names only: no values in logs.
      console.error(`sheets flush failed: ${err instanceof Error ? err.name : 'unknown'}`);
    }
  }
}
