//! Tauri shell. Commands stay thin; logic lives in `display-logic`.

pub mod credentials;
pub mod display;
pub mod redact;
pub mod windows;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(display::fullscreen::DisplayState::default())
        .manage(credentials::CredentialStore::default())
        .invoke_handler(tauri::generate_handler![
            display::commands::qr_open,
            display::commands::qr_fullscreen,
            display::commands::qr_exit_fullscreen,
            display::commands::display_monitors,
            display::commands::display_log,
            credentials::key_get,
            credentials::key_set,
            credentials::key_delete,
            credentials::key_pending_get,
            credentials::key_pending_set,
            credentials::key_pending_delete,
        ])
        .on_window_event(|window, event| {
            // Closing a fullscreen QR window: undo fullscreen first so macOS shows the menu bar
            // and Dock again (US-037-AC5), then let it close.
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                if window.label().starts_with("qr-") {
                    if let Some(w) = window.app_handle().get_webview_window(window.label()) {
                        display::fullscreen::forget(window.app_handle(), &w);
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Ask & Feedback");
}

#[cfg(test)]
mod tests {
    #[test]
    fn links_display_logic() {
        assert_eq!(display_logic::version(), "0.1.0");
    }
}
