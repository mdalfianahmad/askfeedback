//! Keeps an open QR window in step with its item (US-033-AC4, US-033-AC5, US-034-AC3): a new title, name and
//! address pushed from the host screen, closing one item's window, and the `qr-closed` event the host screen
//! listens to. Checks are plain functions so `cargo test` covers them.

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime};

pub const QR_UPDATE_EVENT: &str = "qr-update";
pub const QR_CLOSED_EVENT: &str = "qr-closed";

/// Window label for an item id: 1 to 64 of `A-Z a-z 0-9 _ -` (the rule `qr_open` uses).
pub fn label_for(item_id: &str) -> Option<String> {
    let ok = !item_id.is_empty()
        && item_id.len() <= 64
        && item_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-');
    ok.then(|| format!("qr-{item_id}"))
}

pub fn title_for(name: &str) -> String {
    format!("QR code, {name}")
}

/// What a window needs for an update, or why the request is refused.
#[derive(Debug, PartialEq, Eq)]
pub struct Update {
    pub label: String,
    pub title: String,
    pub name: String,
    pub url: String,
}

pub fn check_update(item_id: &str, name: &str, url: &str) -> Result<Update, String> {
    let label = label_for(item_id).ok_or("invalid itemId")?;
    let name = name.trim();
    if name.is_empty() {
        return Err("invalid name".into());
    }
    let parsed = tauri::Url::parse(url).map_err(|_| "invalid url".to_string())?;
    if parsed.scheme() != "https" && parsed.scheme() != "http" {
        return Err("invalid url".into());
    }
    Ok(Update { label, title: title_for(name), name: name.to_string(), url: url.to_string() })
}

#[derive(Clone, Serialize)]
struct UpdatePayload {
    label: String,
    name: String,
    url: String,
}

/// `qr_update({itemId, name, url})`: new window title, and `qr-update` for the view. No-op when no such window is open.
#[tauri::command]
pub fn qr_update<R: Runtime>(app: AppHandle<R>, item_id: String, name: String, url: String) -> Result<(), String> {
    let u = check_update(&item_id, &name, &url)?;
    let Some(w) = app.get_webview_window(&u.label) else { return Ok(()) };
    w.set_title(&u.title).map_err(|e| e.to_string())?;
    app.emit(QR_UPDATE_EVENT, UpdatePayload { label: u.label, name: u.name, url: u.url }).map_err(|e| e.to_string())
}

/// `qr_close({itemId})`: closes that item's QR window (item deleted).
#[tauri::command]
pub fn qr_close<R: Runtime>(app: AppHandle<R>, item_id: String) -> Result<(), String> {
    let label = label_for(&item_id).ok_or("invalid itemId")?;
    if let Some(w) = app.get_webview_window(&label) {
        w.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Tells the host screen a QR window is gone.
pub fn announce_closed<R: Runtime>(app: &AppHandle<R>, label: &str) {
    if label.starts_with("qr-") {
        let _ = app.emit(QR_CLOSED_EVENT, label.to_string());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @covers US-033-AC5
    #[test]
    fn us_033_ac5_update_sets_the_title_from_the_trimmed_name() {
        let u = check_update("it_aaaaaaaaaaaaaaaaaaa1", "  Contracts 102 ", "https://ask.example.org/c/MN4K7Q").unwrap();
        assert_eq!(u.label, "qr-it_aaaaaaaaaaaaaaaaaaa1");
        assert_eq!(u.title, "QR code, Contracts 102");
        assert_eq!(u.name, "Contracts 102");
    }

    /// @covers US-033-AC5
    #[test]
    fn us_033_ac5_update_refuses_bad_ids_names_and_addresses() {
        assert!(check_update("", "n", "https://a.example/c/X").is_err());
        assert!(check_update("a/b", "n", "https://a.example/c/X").is_err());
        assert!(check_update(&"a".repeat(65), "n", "https://a.example/c/X").is_err());
        assert!(check_update("it_1", "   ", "https://a.example/c/X").is_err());
        assert!(check_update("it_1", "n", "javascript:alert(1)").is_err());
        assert!(check_update("it_1", "n", "not a url").is_err());
    }

    /// @covers US-033-AC4
    #[test]
    fn us_033_ac4_close_targets_only_the_items_own_label() {
        assert_eq!(label_for("it_1").as_deref(), Some("qr-it_1"));
        assert_eq!(label_for("main"), Some("qr-main".to_string()));
        assert_eq!(label_for("../x"), None);
    }
}
