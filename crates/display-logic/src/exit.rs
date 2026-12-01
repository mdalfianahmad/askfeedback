//! Leaving fullscreen (US-037-AC4).

use crate::geometry::{Monitor, Rect};
use crate::strategy::{Strategy, WindowDriver};

/// Where the window goes on exit: back to `prior_window` if `prior_monitor` is still connected,
/// otherwise centred on the main window's monitor at 560x800 logical.
pub fn exit_rect(prior_window: Rect, prior_monitor: Option<&Monitor>, monitors: &[Monitor], main: Option<usize>) -> Rect {
    let _ = (prior_window, prior_monitor, monitors, main);
    todo!()
}

/// Undoes `strategy` and puts the window at `rect`.
pub fn leave_fullscreen<D: WindowDriver>(driver: &mut D, strategy: Strategy, rect: Rect) {
    let _ = (driver, strategy, rect);
    todo!()
}
