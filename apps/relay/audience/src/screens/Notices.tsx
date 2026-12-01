// B13, B14, B15, B17: states with nothing to type.
import { Icon, Shell } from '../ui.tsx';

export function NotOpen({ kind, code, name }: { kind: 'class' | 'event'; code: string; name: string }) {
  return (
    <Shell bar={kind === 'class' ? 'Class Q&A' : 'Event feedback'} kind={kind} code={code}>
      <div className="center">
        <Icon name="lock" />
        <h1 className="h1 ink">Not open right now</h1>
        <div className="name">{name}</div>
        <p className="lead">
          {kind === 'class'
            ? 'The host has not started this session yet, or it has ended. Ask the host to open it, then scan again.'
            : 'This feedback form is not collecting responses right now. Ask the host to open it, then scan again.'}
        </p>
      </div>
    </Shell>
  );
}

export function CantReach({ kind, code, technical, onRetry }: { kind: string; code: string; technical: string; onRetry: () => void }) {
  return (
    <Shell bar="Live Q&A" kind={kind} code={code}>
      <div className="center">
        <Icon name="offline" />
        <h1 className="h1 ink">Can't reach the server</h1>
        <p className="lead">Check your phone's Wi-Fi or mobile data, then try again. If other pages load fine, the host's session may be down. Tell the host.</p>
        <div className="grow" />
        <button type="button" className="btn" onClick={onRetry}>
          Try again
        </button>
        <div className="tech">{technical}</div>
      </div>
    </Shell>
  );
}

export function BadCode() {
  return (
    <Shell bar="Live Q&A" kind="none" code="">
      <div className="center">
        <Icon name="qr" />
        <h1 className="h1 ink">This code doesn't work</h1>
        <p className="lead">The link in this QR code isn't valid, or it has been changed. Ask the host to show the code again, then scan it from the host's screen.</p>
        <div className="grow" />
        <div className="tech">Real codes open a page on {window.location.host}</div>
      </div>
    </Shell>
  );
}

export function Loading({ kind, code }: { kind: string; code: string }) {
  return (
    <Shell bar={kind === 'class' ? 'Class Q&A' : kind === 'event' ? 'Event feedback' : 'Live Q&A'} kind={kind} code={code}>
      <p className="lead center-text" role="status">
        Loading…
      </p>
    </Shell>
  );
}
