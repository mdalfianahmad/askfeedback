//! Which monitor the fullscreen QR goes on (US-035-AC1).

use crate::geometry::Monitor;

/// Picks the target monitor index for the fullscreen QR.
/// `main` and `qr` are the indices of the monitors holding the main and QR windows, if known.
pub fn choose_target(monitors: &[Monitor], main: Option<usize>, qr: Option<usize>) -> Option<usize> {
    let _ = (monitors, main, qr);
    todo!()
}

/// Index of the monitor in `monitors` that is the same display as `wanted` (same name and bounds).
pub fn find_monitor(monitors: &[Monitor], wanted: &Monitor) -> Option<usize> {
    let _ = (monitors, wanted);
    todo!()
}
