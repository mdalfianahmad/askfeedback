// The only JS wrapper around the display commands (TESTING.md section 6).
import type { ItemKind } from '@askfeedback/shared';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';

export const QR_FULLSCREEN_CHANGED = 'qr-fullscreen-changed';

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

export function qrOpen(req: QrOpenRequest): Promise<string> {
  return invoke<string>('qr_open', { itemId: req.itemId, kind: req.kind, name: req.name, url: req.url });
}

export function qrFullscreen(label: string): Promise<FullscreenResult> {
  return invoke<FullscreenResult>('qr_fullscreen', { label });
}

export function qrExitFullscreen(label: string): Promise<void> {
  return invoke<void>('qr_exit_fullscreen', { label });
}

/** Subscribes to `qr-fullscreen-changed`; resolves to the unsubscribe function. */
export function onQrFullscreenChanged(cb: (e: FullscreenChanged) => void): Promise<() => void> {
  return listen<FullscreenChanged>(QR_FULLSCREEN_CHANGED, (e) => cb(e.payload));
}

/** This webview window's label (`qr-<itemId>` in a QR window). */
export function currentWindowLabel(): string {
  return getCurrentWindow().label;
}

/** Diagnostics: the monitors as the Rust side sees them (physical px). */
export function displayMonitors(): Promise<MonitorInfo[]> {
  return invoke<MonitorInfo[]>('display_monitors');
}

/** Diagnostics: the last 20 `fullscreen strategy=…` lines. */
export function displayLog(): Promise<string[]> {
  return invoke<string[]>('display_log');
}
