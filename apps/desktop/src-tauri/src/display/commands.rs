//! Tauri commands for the QR window. Thin: validation and decisions live in `spec` and `display-logic`.

use tauri::{AppHandle, Runtime};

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
