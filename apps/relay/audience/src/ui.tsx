import type { ReactNode } from 'react';

export function Shell({ bar, kind, code, roomy, children }: { bar: string; kind: string; code: string; roomy?: boolean; children: ReactNode }) {
  return (
    <div className="page" data-testid="audience-shell" data-kind={kind} data-code={code}>
      <header className="bar">{bar}</header>
      <main className={roomy ? 'main roomy' : 'main'}>{children}</main>
    </div>
  );
}

export function Banner({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="banner" role="alert">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="banner-icon">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v6M12 16.5v.01" />
      </svg>
      <span>
        <b>{title}</b> {children}
      </span>
    </div>
  );
}

export function Counter({ n, max, align }: { n: number; max: number; align?: 'end' }) {
  return (
    <span className={`counter${n >= max - 20 ? ' warn' : ''}${align === 'end' ? ' end' : ''}`}>
      {n} / {max}
    </span>
  );
}

export function Icon({ name }: { name: 'check' | 'lock' | 'offline' | 'qr' }) {
  const common = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (name === 'check')
    return (
      <svg width="72" height="72" viewBox="0 0 24 24" stroke="#146B3A" strokeWidth="1.8" {...common}>
        <circle cx="12" cy="12" r="10" />
        <path d="M7.5 12.5l3 3 6-6.5" />
      </svg>
    );
  if (name === 'lock')
    return (
      <svg width="64" height="64" viewBox="0 0 24 24" stroke="#645C53" strokeWidth="1.6" {...common}>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
    );
  if (name === 'offline')
    return (
      <svg width="64" height="64" viewBox="0 0 24 24" stroke="#792619" strokeWidth="1.6" {...common}>
        <path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16.2a5 5 0 0 1 7 0M12 20v.01" />
        <path d="M3 3l18 18" />
      </svg>
    );
  return (
    <svg width="64" height="64" viewBox="0 0 24 24" stroke="#792619" strokeWidth="1.6" {...common}>
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M20 20h.01M17 17v3" />
      <path d="M2 2l20 20" />
    </svg>
  );
}
