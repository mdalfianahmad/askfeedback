// "Session stopped" banner (B2, B6), shared by the class and event live screens (US-029-AC3, US-024-AC4).
export const STOPPED_TEXT =
  'Session stopped. Phones that scan the QR code see “Not open right now”. Questions already received stay here and in the spreadsheet.';
export const AUTO_STOPPED_TEXT = 'This session stopped automatically after 12 hours.';
const TAIL = 'Phones that scan the QR code see “Not open right now”. Questions already received stay here and in the spreadsheet.';
/** B6: an event keeps no answers on screen, so its banner points to the spreadsheet only. */
export const EVENT_STOPPED_TEXT = 'Session stopped. Phones that scan the QR code see “Not open right now”. Responses already received stay in the spreadsheet.';
const EVENT_TAIL = 'Phones that scan the QR code see “Not open right now”. Responses already received stay in the spreadsheet.';

export function StoppedBanner({ reason, kind = 'class' }: { reason: 'host' | 'auto' | null; kind?: 'class' | 'event' }) {
  const stoppedText = kind === 'event' ? EVENT_STOPPED_TEXT : STOPPED_TEXT;
  const tail = kind === 'event' ? EVENT_TAIL : TAIL;
  return (
    <div role="status" className="stopped-banner">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#792619" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flex: 'none' }}>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
      {reason === 'auto' ? (
        <span>
          <span>{AUTO_STOPPED_TEXT}</span> {tail}
        </span>
      ) : (
        <span>{stoppedText}</span>
      )}
    </div>
  );
}
