//! Watches the monitor list while the QR is fullscreen (US-038).

use crate::geometry::Monitor;
use crate::strategy::Strategy;

/// How often the desktop app polls the monitor list while fullscreen, in milliseconds.
pub const WATCH_POLL_MS: u64 = 2000;

/// What the desktop app must do after a poll.
#[derive(Clone, Debug, PartialEq)]
pub enum WatchAction {
    Nothing,
    /// The target display is gone: leave fullscreen and move the window to the main window's monitor.
    ExitToMain,
    /// The target display changed size: run this strategy again on the new bounds.
    Rerun { strategy: Strategy, target: Monitor },
}

/// Tracks one fullscreen QR window's target display.
#[derive(Clone, Debug)]
pub struct Watcher {
    target: Monitor,
    strategy: Strategy,
    finished: bool,
}

impl Watcher {
    pub fn new(target: Monitor, strategy: Strategy) -> Self {
        Self { target, strategy, finished: false }
    }

    /// Feeds one polled monitor list.
    pub fn poll(&mut self, monitors: &[Monitor]) -> WatchAction {
        let _ = monitors;
        todo!()
    }
}
