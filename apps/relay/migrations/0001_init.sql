-- SC-15 data model (US-091). Written here, applied locally by the test harness and
-- `npm run db:reset:local`; the owner applies it to the remote database.
-- IDs: <prefix>_<20 lowercase base-32> with prefixes it_, st_, fq_, jb_. Times: UTC milliseconds.

CREATE TABLE workspace (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  key_hash   TEXT    NOT NULL,
  created_at INTEGER NOT NULL,
  rotated_at INTEGER
);

CREATE TABLE items (
  id                TEXT    PRIMARY KEY,
  kind              TEXT    NOT NULL CHECK (kind IN ('class', 'event')),
  name              TEXT    NOT NULL,
  code              TEXT    NOT NULL UNIQUE,
  form_title        TEXT,
  form_description  TEXT,
  form_version      INTEGER NOT NULL DEFAULT 1,
  spreadsheet_id    TEXT,
  spreadsheet_url   TEXT,
  spreadsheet_state TEXT    NOT NULL DEFAULT 'pending' CHECK (spreadsheet_state IN ('pending', 'ready', 'missing')),
  flush_lease_until INTEGER,
  archived_at       INTEGER,
  deleted_at        INTEGER,
  created_at        INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL
);

CREATE TABLE form_questions (
  id           TEXT    PRIMARY KEY,
  item_id      TEXT    NOT NULL REFERENCES items (id),
  position     INTEGER NOT NULL,
  text         TEXT    NOT NULL,
  type         TEXT    NOT NULL CHECK (type IN ('short', 'paragraph', 'multiple_choice', 'checkboxes')),
  required     INTEGER NOT NULL DEFAULT 0 CHECK (required IN (0, 1)),
  options_json TEXT    NOT NULL DEFAULT '[]'
);
CREATE INDEX form_questions_item ON form_questions (item_id, position);

CREATE TABLE sittings (
  id                      TEXT    PRIMARY KEY,
  item_id                 TEXT    NOT NULL REFERENCES items (id),
  started_at              INTEGER NOT NULL,
  stopped_at              INTEGER,
  stop_reason             TEXT    CHECK (stop_reason IN ('host', 'auto')),
  tab_title               TEXT,
  sheet_id                INTEGER,
  name_snapshot           TEXT    NOT NULL,
  questions_snapshot_json TEXT,
  form_version            INTEGER,
  next_row                INTEGER NOT NULL DEFAULT 2,
  submission_count        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX sittings_item ON sittings (item_id, started_at);
-- One open sitting per item.
CREATE UNIQUE INDEX sittings_one_open ON sittings (item_id) WHERE stopped_at IS NULL;

CREATE TABLE submissions (
  seq             INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id   TEXT    NOT NULL UNIQUE,
  sitting_id      TEXT    NOT NULL REFERENCES sittings (id),
  item_id         TEXT    NOT NULL REFERENCES items (id),
  received_at     INTEGER NOT NULL,
  row_number      INTEGER,
  payload_json    TEXT    NOT NULL,
  hidden          INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  sheet_status    TEXT    NOT NULL DEFAULT 'pending' CHECK (sheet_status IN ('pending', 'written')),
  attempts        INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER,
  written_at      INTEGER,
  last_error      TEXT,
  UNIQUE (sitting_id, row_number)
);
CREATE INDEX submissions_pending ON submissions (sheet_status, next_attempt_at);

CREATE TABLE sheet_jobs (
  id              TEXT    PRIMARY KEY,
  item_id         TEXT    NOT NULL REFERENCES items (id),
  sitting_id      TEXT    REFERENCES sittings (id),
  kind            TEXT    NOT NULL CHECK (kind IN ('create_spreadsheet', 'rename_spreadsheet', 'ensure_tab')),
  status          TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
  attempts        INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER,
  last_error      TEXT,
  created_at      INTEGER NOT NULL
);
CREATE INDEX sheet_jobs_pending ON sheet_jobs (status, next_attempt_at);

CREATE TABLE rate_counters (
  key          TEXT    NOT NULL,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE TABLE google_state (
  id              INTEGER PRIMARY KEY CHECK (id = 1),
  state           TEXT    NOT NULL,
  last_error      TEXT,
  last_success_at INTEGER,
  last_failure_at INTEGER,
  last_probe_at   INTEGER
);

CREATE TABLE kv (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  expires_at INTEGER
);

-- Fake Google driver only; never read by production code paths.
CREATE TABLE fake_sheets (
  spreadsheet_id TEXT    NOT NULL,
  sheet_id       INTEGER NOT NULL,
  title          TEXT    NOT NULL,
  cells_json     TEXT    NOT NULL DEFAULT '{}',
  meta_json      TEXT    NOT NULL DEFAULT '{}',
  PRIMARY KEY (spreadsheet_id, sheet_id)
);
