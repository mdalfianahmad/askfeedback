// Banner (brick or amber), used on every screen. `details` adds a Details toggle.
import { useState, type ReactNode } from 'react';

export interface BannerProps {
  variant: 'brick' | 'amber';
  children: ReactNode;
  details?: string | null;
}

export function Banner({ variant, children, details }: BannerProps) {
  const [open, setOpen] = useState(false);
  return (
    <div role="status" className={`banner banner-${variant}`} data-banner={variant}>
      <div className="banner-main">
        <span>{children}</span>
        {details ? (
          <button type="button" className="banner-details" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            Details
          </button>
        ) : null}
      </div>
      {details && open ? <div className="banner-technical">{details}</div> : null}
    </div>
  );
}
