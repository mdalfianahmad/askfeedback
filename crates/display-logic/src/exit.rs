//! Leaving fullscreen (US-037-AC4).

use crate::geometry::{Monitor, Rect};
use crate::strategy::{centred, logical_qr_size, revert, Strategy, WindowDriver};
use crate::target::find_monitor;

/// Where the window goes on exit: back to `prior_window` if `prior_monitor` is still connected
/// (same name and bounds), otherwise centred on the main window's monitor (the first monitor if
/// that is unknown) at 560x800 logical. With no monitors reported, the window stays at `prior_window`.
pub fn exit_rect(
    prior_window: Rect,
    prior_monitor: Option<&Monitor>,
    monitors: &[Monitor],
    main: Option<usize>,
) -> Rect {
    if prior_monitor
        .and_then(|m| find_monitor(monitors, m))
        .is_some()
    {
        return prior_window;
    }
    let Some(home) = main
        .and_then(|i| monitors.get(i))
        .or_else(|| monitors.first())
    else {
        return prior_window;
    };
    let (w, h) = logical_qr_size(home.scale);
    centred(&home.rect, w, h)
}

/// Undoes `strategy` and puts the window at `rect`.
pub fn leave_fullscreen<D: WindowDriver>(driver: &mut D, strategy: Strategy, rect: Rect) {
    revert(driver, strategy);
    // Errors are ignored: the window is already windowed; a failed move leaves it usable.
    let _ = driver.set_position(rect.x, rect.y);
    let _ = driver.set_size(rect.width, rect.height);
}
