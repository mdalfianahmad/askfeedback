//! Tauri shell. Commands stay thin; logic lives in `display-logic`.

pub mod credentials;
pub mod display;
pub mod qr_sync;
pub mod redact;
pub mod windows;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Must be the first plugin (US-087-AC4).
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| windows::on_second_instance(app)))
        // The main window's state is restored in setup, so the off-screen rule runs after it (US-086-AC4).
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION
                        | tauri_plugin_window_state::StateFlags::MAXIMIZED,
                )
                // Only the main window keeps a saved state; QR windows are placed by the display code.
                .with_filter(|label| label == "main")
                .skip_initial_state("main")
                .build(),
        )
        .plugin(tauri_plugin_clipboard_manager::init())
        // US-031: opens spreadsheet links; its capability is scoped to https://docs.google.com/spreadsheets/*.
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            if let Some(main) = app.get_webview_window("main") {
                windows::restore_main(&main);
            }
            Ok(())
        })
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
            windows::qr_close_all,
            qr_sync::qr_update,
            qr_sync::qr_close,
        ])
        .on_window_event(|window, event| {
            // A QR window went away: the host screen stops counting it (keep-awake, US-039).
            if let tauri::WindowEvent::Destroyed = event {
                qr_sync::announce_closed(window.app_handle(), window.label());
            }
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
