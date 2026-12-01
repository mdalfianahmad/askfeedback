//! Pure display logic for the desktop app (PRD 8.2.9): monitor choice, the fullscreen strategy
//! runner with read-back checks, exit placement and the monitor watcher.
//! This crate never depends on Tauri, so it tests on Linux CI with a fake window driver.

mod exit;
mod geometry;
mod strategy;
mod target;
mod watcher;

pub use exit::{exit_rect, leave_fullscreen};
pub use geometry::{Monitor, Rect};
pub use strategy::{
    enter_fullscreen, log_line, logical_qr_size, matches_target, strategy_order, Attempt, Outcome,
    Platform, ReadBack, RunReport, Strategy, WindowDriver, READ_BACK_TOLERANCE_PX, SETTLE_POLLS,
    SETTLE_WAIT_MS,
};
pub use target::{choose_target, find_monitor};
pub use watcher::{WatchAction, Watcher, WATCH_POLL_MS};

/// Crate version, so the desktop crate can prove it links this library.
pub fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reports_its_version() {
        assert_eq!(version(), "0.1.0");
    }
}
