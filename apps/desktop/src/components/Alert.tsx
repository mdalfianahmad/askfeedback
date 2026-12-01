import type { Notice } from '../session/Session.tsx';

export function Alert({ notice }: { notice: Notice }) {
  return (
    <div role="alert" className="alert">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6M12 16.5v.01" />
      </svg>
      <div>
        <div>{notice.message}</div>
        {notice.technical ? <div className="technical">{notice.technical}</div> : null}
      </div>
    </div>
  );
}
