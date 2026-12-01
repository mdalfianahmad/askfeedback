//! Tauri shell. Commands stay thin; logic lives in `display-logic`.

pub mod credentials;
pub mod display;
pub mod keepawake;
pub mod qr_sync;
pub mod quit;
pub mod redact;
pub mod windows;

use tauri::{Emitter, Manager};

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
        // US-082: update checks and installs; the JS side decides when (never without a click).
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            if let Some(main) = app.get_webview_window("main") {
                windows::restore_main(&main);
            }
            Ok(())
        })
        .manage(display::fullscreen::DisplayState::default())
        .manage(credentials::CredentialStore::default())
        .manage(keepawake::SystemKeepAwake::default())
        .manage(quit::QuitState::default())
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
            keepawake::keepawake_set,
            quit::open_session_set,
            quit::app_quit,
            quit::app_restart,
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                // A QR window went away: the host screen stops counting it (keep-awake, US-039).
                qr_sync::announce_closed(window.app_handle(), window.label());
                // The main window is gone (macOS keeps the app running): nothing is on show, so the display
                // assertion goes back and a later quit needs no question.
                if window.label() == "main" {
                    window.app_handle().state::<keepawake::SystemKeepAwake>().release();
                    window.app_handle().state::<quit::QuitState>().open.store(false, std::sync::atomic::Ordering::SeqCst);
                }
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
        .build(tauri::generate_context!())
        .expect("error while building Ask & Feedback")
        .run(|app, event| match event {
            // US-087-AC2: a user-initiated quit with an open session is held back; the host screen asks.
            tauri::RunEvent::ExitRequested { api, code, .. } => {
                if app.state::<quit::QuitState>().action(code.is_none()) == quit::ExitAction::Ask {
                    api.prevent_exit();
                    let _ = app.emit("quit-requested", ());
                }
            }
            // US-039-AC1: the display assertion is given back on every exit path.
            tauri::RunEvent::Exit => app.state::<keepawake::SystemKeepAwake>().release(),
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    #[test]
    fn links_display_logic() {
        assert_eq!(display_logic::version(), "0.1.0");
    }
}
