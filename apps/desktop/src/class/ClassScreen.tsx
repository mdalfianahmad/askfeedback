// Class screen (B2): status, counter, Start/Stop, Show QR code, Open spreadsheet, question bubbles newest first.
import { countLabel, formatTime, formatWeekdayDate } from '@askfeedback/shared';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { ItemHeader } from '../items/ItemHeader.tsx';
import { useItem } from '../items/useItem.ts';
import { openSessions } from '../session/openSessions.ts';
import { OpenSpreadsheetButton } from '../session/OpenSpreadsheetButton.tsx';
import { hideQuestion, type LiveQuestion } from '../session/sessionApi.ts';
import { useSession, errorText } from '../session/Session.tsx';
import { ShowQrButton } from '../session/ShowQrButton.tsx';
import { StartStopButton } from '../session/StartStopButton.tsx';
import { StoppedBanner } from '../session/StoppedBanner.tsx';
import { useClassLive } from './useClassLive.ts';
import './class.css';

export const WAITING = 'Waiting for the first question. Show the QR code so people can scan it.';
export const NEVER_RUN = 'No questions yet. Press Start session, then show the QR code.';
export const HIDE_CONFIRM = 'Hide this question from the screen? It stays in the spreadsheet.';

function Bubble({ q, newest, onHide }: { q: LiveQuestion; newest: boolean; onHide: () => void }) {
  return (
    <div
      data-testid="bubble"
      className={newest ? 'bubble bubble-new' : 'bubble'}
      style={{
        maxWidth: '400px',
        border: newest ? '2px solid #6B0A0C' : '1px solid #DDD0BB',
        boxShadow: newest ? '0 8px 22px rgba(107,10,12,.18)' : undefined,
      }}
    >
      {newest ? <span className="new-tag">NEW</span> : null}
      {/* Plain text child: never markup (US-027-AC4, US-076-AC2). */}
      <div data-testid="bubble-text" className="bubble-text" style={{ overflowWrap: 'anywhere' }}>
        {q.text}
      </div>
      <div className="bubble-time">{formatTime(q.receivedAt)}</div>
      <button type="button" className="hide-btn" aria-label="Hide this question" onClick={onHide}>
        Hide
      </button>
    </div>
  );
}

export function ClassScreen({ itemId }: { itemId: string }) {
  const { api } = useSession();
  const { item, name, update } = useItem(itemId);
  const live = useClassLive(itemId);
  const [hiding, setHiding] = useState<LiveQuestion | null>(null);
  const [hideError, setHideError] = useState<string | null>(null);

  const open = live.open;
  const sitting = live.sitting;
  const neverRun = live.loaded && sitting === null;
  const stopped = live.loaded && !open && sitting !== null;
  const statusText = open ? 'Receiving questions' : stopped ? 'Stopped' : 'Not started';
  const statusColor = open ? '#146B3A' : stopped ? '#792619' : '#645C53';
  const subtitle = sitting
    ? `${formatWeekdayDate(sitting.startedAt)}. Started ${formatTime(sitting.startedAt)}. A fresh screen each sitting. Every question is also logged to this class's spreadsheet.`
    : "Not started yet.";

  // What this laptop shows: keep-awake and the quit question follow it (US-039, US-087-AC2).
  const loaded = live.loaded;
  useEffect(() => {
    if (loaded) openSessions.setScreen({ itemId, open });
  }, [loaded, itemId, open]);
  useEffect(() => () => openSessions.setScreen(null), []);

  const confirmHide = async () => {
    const q = hiding;
    setHiding(null);
    if (!q) return;
    setHideError(null);
    try {
      await hideQuestion(api, itemId, q.id);
      live.dropQuestion(q.id);
    } catch (err) {
      setHideError(errorText(err));
    }
  };

  return (
    <div className="page class-page">
      <span className="sr-only" data-testid="screen-name">
        Class
      </span>
      <div className="page-inner class-inner">
        <ItemHeader
          item={item}
          title={name}
          onRenamed={update}
          above={
            <div className="class-eyebrow">
              <span className="kind-tag">CLASS</span>
              <span className="status-text" style={{ color: statusColor }}>
                <span className={open ? 'status-dot pulse-dot' : 'status-dot'} style={{ background: statusColor }} />
                {statusText}
              </span>
            </div>
          }
          below={<div className="class-subtitle">{subtitle}</div>}
          actions={
            <div className="class-actions">
              <div className="counter" data-testid="counter">
                <span className="counter-n">{live.count}</span>
                <span className="counter-l">{countLabel('class', live.count)}</span>
              </div>
              <StartStopButton itemId={itemId} open={open} onStarted={() => live.reset()} onStopped={() => live.refresh()} />
              <ShowQrButton itemId={itemId} kind="class" name={name} code={item?.code ?? null} />
              <OpenSpreadsheetButton item={item} />
            </div>
          }
        />
        {stopped ? <StoppedBanner reason={sitting?.stopReason ?? null} /> : null}
        {hideError ? (
          <div role="alert" className="hint-bad">
            {hideError}
          </div>
        ) : null}
        <section className="bubble-panel" aria-label="Questions, newest first">
          <div className="panel-head">Newest first</div>
          <div className="bubble-list">
            {live.questions.length === 0 ? (
              live.loaded ? (
                open || neverRun ? <p className="muted empty-note">{neverRun ? NEVER_RUN : WAITING}</p> : null
              ) : null
            ) : (
              live.questions.map((q, i) => <Bubble key={q.id} q={q} newest={i === 0} onHide={() => setHiding(q)} />)
            )}
          </div>
        </section>
      </div>
      {hiding ? <ConfirmDialog message={HIDE_CONFIRM} confirmLabel="Hide" danger onConfirm={() => void confirmHide()} onCancel={() => setHiding(null)} /> : null}
    </div>
  );
}
