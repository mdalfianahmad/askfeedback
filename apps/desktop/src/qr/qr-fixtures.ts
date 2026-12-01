// QR fixtures for tests and the diagnostics screen: the board B1 class and event items.
import { CLASS_CODE, EVENT_CODE, homeItems } from '../../../../fixtures/index.ts';

const classItem = homeItems.find((i) => i.kind === 'class' && i.code === CLASS_CODE);
const eventItem = homeItems.find((i) => i.kind === 'event' && i.code === EVENT_CODE);
if (!classItem || !eventItem) throw new Error('QR fixtures missing from fixtures/index.ts');

export const LOCAL_BASE = 'http://localhost:8787';
export const classQr = { itemId: classItem.id, kind: 'class' as const, name: classItem.name, url: `${LOCAL_BASE}/c/${CLASS_CODE}` };
export const eventQr = { itemId: eventItem.id, kind: 'event' as const, name: eventItem.name, url: `${LOCAL_BASE}/f/${EVENT_CODE}` };
