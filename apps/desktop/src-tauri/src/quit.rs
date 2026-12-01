//! Quit confirmation (US-087-AC2). The host screen reports whether it shows an open session; when the user
//! quits (menu, Cmd+Q, last window closed) and one is open, the exit is held back and the screen asks.
//! "Quit" calls `app_quit`, which exits for real. The session itself is never stopped by quitting.

use std::sync::atomic::{AtomicBool, Ordering};

#[derive(Debug, PartialEq, Eq)]
pub enum ExitAction {
    Allow,
    /// Hold the exit and ask the host.
    Ask,
}

/// `user_initiated` is true when the exit request carries no exit code (the user asked, not our own `exit`).
pub fn decide(open: bool, confirmed: bool, user_initiated: bool) -> ExitAction {
    if open && !confirmed && user_initiated {
        ExitAction::Ask
    } else {
        ExitAction::Allow
    }
}

#[derive(Default)]
pub struct QuitState {
    pub open: AtomicBool,
    pub confirmed: AtomicBool,
}

impl QuitState {
    pub fn action(&self, user_initiated: bool) -> ExitAction {
        decide(self.open.load(Ordering::SeqCst), self.confirmed.load(Ordering::SeqCst), user_initiated)
    }
}

/// `open_session_set({open})`: this laptop shows (or no longer shows) an open session.
#[tauri::command]
pub fn open_session_set(state: tauri::State<'_, QuitState>, open: bool) {
    state.open.store(open, Ordering::SeqCst);
}

/// `app_quit()`: the host confirmed. Exits (the QR windows go with the process); the keep-awake assertion is released at `RunEvent::Exit`.
#[tauri::command]
pub fn app_quit<R: tauri::Runtime>(app: tauri::AppHandle<R>, state: tauri::State<'_, QuitState>) {
    state.confirmed.store(true, Ordering::SeqCst);
    app.exit(0);
}

/// `app_restart()`: start the version the updater just installed (US-082-AC2). Called only after the host pressed
/// Restart now, which is disabled while a live screen or a QR window is open, so the quit question is skipped.
#[tauri::command]
pub fn app_restart<R: tauri::Runtime>(app: tauri::AppHandle<R>, state: tauri::State<'_, QuitState>) {
    state.confirmed.store(true, Ordering::SeqCst);
    app.restart();
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @covers US-087-AC2
    #[test]
    fn us_087_ac2_quitting_with_an_open_session_asks_first() {
        assert_eq!(decide(true, false, true), ExitAction::Ask);
    }

    /// @covers US-087-AC2
    #[test]
    fn us_087_ac2_no_open_session_or_a_confirmed_quit_or_our_own_exit_goes_through() {
        assert_eq!(decide(false, false, true), ExitAction::Allow);
        assert_eq!(decide(true, true, true), ExitAction::Allow);
        assert_eq!(decide(true, false, false), ExitAction::Allow);
    }

    /// @covers US-087-AC2
    #[test]
    fn us_087_ac2_state_reads_the_flags_the_host_screen_set() {
        let s = QuitState::default();
        assert_eq!(s.action(true), ExitAction::Allow);
        s.open.store(true, Ordering::SeqCst);
        assert_eq!(s.action(true), ExitAction::Ask);
        s.confirmed.store(true, Ordering::SeqCst);
        assert_eq!(s.action(true), ExitAction::Allow);
    }
}
