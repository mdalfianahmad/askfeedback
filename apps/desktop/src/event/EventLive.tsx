// Event live (B6): status, the respondent count with its +N badge, the latest response time, Start/Stop,
// Show QR code, Edit questions and Open spreadsheet. Answers are never shown here.
import { countLabel, formatTime, formatWeekdayDate } from '@askfeedback/shared';
import { useEffect } from 'react';
import { ItemHeader } from '../items/ItemHeader.tsx';
import { useItem } from '../items/useItem.ts';
import { openSessions } from '../session/openSessions.ts';
import { OpenSpreadsheetButton } from '../session/OpenSpreadsheetButton.tsx';
import { useSession } from '../session/Session.tsx';
import { ShowQrButton } from '../session/ShowQrButton.tsx';
import { StartStopButton } from '../session/StartStopButton.tsx';
import { StoppedBanner } from '../session/StoppedBanner.tsx';
import { useCountBadge, useReducedMotion } from './useCountBadge.ts';
import { useEventLive } from './useEventLive.ts';
import '../class/class.css';
import './event-live.css';

export const EDIT_LOCKED = 'Stop the session to edit questions.';

export function EventLive({ itemId }: { itemId: string }) {
  const { navigate } = useSession();
  const { item, name, update } = useItem(itemId);
  const live = useEventLive(itemId);
  const reduced = useReducedMotion();
  const badge = useCountBadge(live.loaded, live.sitting?.id ?? null, live.count);

  const { open, sitting, loaded } = live;
  const stopped = loaded && !open && sitting !== null;
  const statusText = open ? 'Collecting responses' : stopped ? 'Stopped' : 'Not started';
  const statusColor = open ? '#146B3A' : stopped ? '#792619' : '#645C53';
  const subtitle = sitting
    ? `${formatWeekdayDate(sitting.startedAt)}. Started ${formatTime(sitting.startedAt)}. Answers go straight to this event's spreadsheet and are not shown here.`
    : 'Not started yet.';

  // What this laptop shows: keep-awake and the quit question follow it (US-039, US-087-AC2).
  useEffect(() => {
    if (loaded) openSessions.setScreen({ itemId, open });
  }, [loaded, itemId, open]);
  useEffect(() => () => openSessions.setScreen(null), []);

  return (
    <div className="page class-page event-page">
      <span className="sr-only" data-testid="screen-name">
        Event
      </span>
      <div className="page-inner class-inner">
        <ItemHeader
          item={item}
          title={name}
          onRenamed={update}
          above={
            <div className="class-eyebrow">
              <span className="kind-tag event-tag" data-testid="kind-tag">
                EVENT
              </span>
              <span className="status-text" style={{ color: statusColor }}>
                <span className={open ? 'status-dot pulse-dot' : 'status-dot'} style={{ background: statusColor }} />
                {statusText}
              </span>
            </div>
          }
          below={<div className="class-subtitle">{subtitle}</div>}
          actions={
            <div className="class-actions">
              <StartStopButton itemId={itemId} open={open} onStarted={() => live.reset()} onStopped={() => live.refresh()} />
              <ShowQrButton itemId={itemId} kind="event" name={name} code={item?.code ?? null} />
              <button
                type="button"
                className="session-btn sheet-btn"
                disabled={!loaded || open}
                title={open ? EDIT_LOCKED : undefined}
                onClick={() => navigate({ name: 'builder', itemId })}
              >
                Edit questions
              </button>
              <OpenSpreadsheetButton item={item} />
            </div>
          }
        />
        {stopped ? <StoppedBanner kind="event" reason={sitting?.stopReason ?? null} /> : null}
        <section className="count-panel" aria-label="Respondents">
          <div className="count-wrap">
            <div className={badge !== null && !reduced ? 'count-n count-bump' : 'count-n'} data-testid="respondent-count">
              {live.count}
            </div>
            {badge !== null ? (
              <div className={reduced ? 'count-badge' : 'count-badge badge-animate'} data-testid="count-badge" data-motion={reduced ? 'reduced' : 'full'}>
                +{badge}
              </div>
            ) : null}
          </div>
          <div className="count-label">{countLabel('event', live.count)}</div>
          {live.count > 0 && live.lastAt !== null ? <div className="count-latest">Latest response at {formatTime(live.lastAt)}</div> : null}
        </section>
      </div>
    </div>
  );
}
