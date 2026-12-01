// One Home card (B1): kind tag, status, name, meta from shared itemMeta, action.
import { itemMeta, itemStatusText } from '@askfeedback/shared';
import type { CachedItem } from './cache.ts';

export const COLORS = { forest: '#146B3A', brick: '#792619', muted: '#645C53' } as const;

export interface ItemCardProps {
  item: CachedItem;
  /** Cached list: the status is not known (US-079-AC2). */
  statusUnknown?: boolean;
  onOpen(): void;
  onUnarchive?: () => void;
  unarchiveDisabled?: boolean;
  unarchiveTitle?: string;
}

export function ItemCard({ item, statusUnknown, onOpen, onUnarchive, unarchiveDisabled, unarchiveTitle }: ItemCardProps) {
  const open = item.status === 'open';
  const stColor = statusUnknown || !open ? COLORS.muted : COLORS.forest;
  const stText = statusUnknown ? 'Status unknown' : itemStatusText(item.status);
  const cta = item.kind === 'class' ? 'Open class' : 'Open event';
  return (
    <div className="item-card" data-testid="item-card" data-kind={item.kind} title={item.name}>
      <div className="item-card-top">
        <span className="kind-tag" style={{ background: item.kind === 'class' ? COLORS.forest : COLORS.brick }}>
          {item.kind === 'class' ? 'CLASS' : 'EVENT'}
        </span>
        {item.archived ? <span className="kind-tag archived-tag">ARCHIVED</span> : null}
        <span className="item-status" style={{ color: stColor }}>
          <span className="dot" style={{ background: stColor }} />
          <span style={{ color: stColor }}>{stText}</span>
        </span>
      </div>
      <div className="item-name clamp-2">{item.name}</div>
      <div className="item-meta">{itemMeta(item)}</div>
      <div className="item-actions">
        <button type="button" className="item-open" onClick={onOpen}>
          <span>{cta}</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
        {onUnarchive ? (
          <button type="button" className="btn-outline unarchive" disabled={unarchiveDisabled} title={unarchiveTitle} onClick={onUnarchive}>
            Unarchive
          </button>
        ) : null}
      </div>
    </div>
  );
}
