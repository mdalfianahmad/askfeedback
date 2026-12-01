//! Tauri commands for the QR window. Thin: validation and decisions live in `spec` and `display-logic`.

use serde::Serialize;
use tauri::{AppHandle, Runtime, State};

use super::driver::to_monitor;
use super::fullscreen::{self, DisplayState, FullscreenResult};
use super::host::TauriHost;
use super::spec::{open_or_focus, QrRequest};

/// `qr_open({itemId, kind, name, url})`: opens the QR window or focuses the open one. Returns its label.
#[tauri::command]
pub async fn qr_open<R: Runtime>(
    app: AppHandle<R>,
    item_id: String,
    kind: String,
    name: String,
    url: String,
) -> Result<String, String> {
    let req = QrRequest {
        item_id,
        kind,
        name,
        url,
    };
    open_or_focus(&mut TauriHost { app: &app }, &req)
}

/// `qr_fullscreen(label)`: fullscreen on the chosen display, verified by read-back.
#[tauri::command]
pub async fn qr_fullscreen<R: Runtime>(
    app: AppHandle<R>,
    label: String,
) -> Result<FullscreenResult, String> {
    tauri::async_runtime::spawn_blocking(move || fullscreen::enter(&app, &label))
        .await
        .map_err(|e| e.to_string())?
}

/// `qr_exit_fullscreen(label)`: back to the window's earlier bounds. Does not focus the QR window.
#[tauri::command]
pub async fn qr_exit_fullscreen<R: Runtime>(
    app: AppHandle<R>,
    label: String,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || fullscreen::exit(&app, &label))
        .await
        .map_err(|e| e.to_string())?
}

/// A monitor as the diagnostics screen lists it (physical px).
#[derive(Clone, Debug, Serialize)]
pub struct MonitorDto {
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub scale: f64,
}

/// `display_monitors()`: the monitors as Rust sees them (diagnostics screen).
#[tauri::command]
pub fn display_monitors<R: Runtime>(app: AppHandle<R>) -> Result<Vec<MonitorDto>, String> {
    let ms = app.available_monitors().map_err(|e| e.to_string())?;
    Ok(ms
        .iter()
        .map(to_monitor)
        .map(|m| MonitorDto {
            name: m.name,
            x: m.rect.x,
            y: m.rect.y,
            width: m.rect.width,
            height: m.rect.height,
            scale: m.scale,
        })
        .collect())
}

/// `display_log()`: the last 20 `fullscreen strategy=…` lines (diagnostics screen).
#[tauri::command]
pub fn display_log(state: State<'_, DisplayState>) -> Vec<String> {
    state
        .log
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .lines()
}
