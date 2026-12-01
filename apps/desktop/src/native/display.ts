// The only JS wrapper around the display commands (TESTING.md section 6).
import type { ItemKind } from '@askfeedback/shared';

export type StrategyCode = 'a' | 'b' | 'c';

export interface QrOpenRequest {
  itemId: string;
  kind: ItemKind;
  name: string;
  url: string;
}

export interface FullscreenResult {
  ok: boolean;
  monitorName: string;
  strategy: StrategyCode | null;
  tried: StrategyCode[];
}

export interface FullscreenChanged {
  label: string;
  active: boolean;
  monitorName: string | null;
  strategy: StrategyCode | null;
}

export interface MonitorInfo {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
}

const notYet = (): never => {
  throw new Error('not implemented');
};

export function qrOpen(_req: QrOpenRequest): Promise<string> {
  return notYet();
}
export function qrFullscreen(_label: string): Promise<FullscreenResult> {
  return notYet();
}
export function qrExitFullscreen(_label: string): Promise<void> {
  return notYet();
}
export function onQrFullscreenChanged(_cb: (e: FullscreenChanged) => void): Promise<() => void> {
  return notYet();
}
export function currentWindowLabel(): string {
  return notYet();
}
export function displayMonitors(): Promise<MonitorInfo[]> {
  return notYet();
}
export function displayLog(): Promise<string[]> {
  return notYet();
}
