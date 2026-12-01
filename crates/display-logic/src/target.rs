//! Which monitor the fullscreen QR goes on (US-035-AC1).

use crate::geometry::Monitor;

/// Picks the target monitor index for the fullscreen QR.
/// `main` and `qr` are the indices of the monitors holding the main and QR windows, if known;
/// out-of-range indices count as unknown.
///
/// Rule: a monitor other than `main`; prefer `qr` if it is not `main`; otherwise the largest by
/// physical area, ties to the lowest index.
pub fn choose_target(
    monitors: &[Monitor],
    main: Option<usize>,
    qr: Option<usize>,
) -> Option<usize> {
    let main = main.filter(|&i| i < monitors.len());
    let qr = qr.filter(|&i| i < monitors.len());
    if let Some(q) = qr {
        if Some(q) != main {
            return Some(q);
        }
    }
    largest(monitors, |i| Some(i) != main)
}

fn largest(monitors: &[Monitor], keep: impl Fn(usize) -> bool) -> Option<usize> {
    let mut best: Option<usize> = None;
    for (i, m) in monitors.iter().enumerate() {
        if !keep(i) {
            continue;
        }
        match best {
            Some(b) if monitors[b].rect.area() >= m.rect.area() => {}
            _ => best = Some(i),
        }
    }
    best
}

/// Index of the monitor in `monitors` that is the same display as `wanted` (same name and bounds).
pub fn find_monitor(monitors: &[Monitor], wanted: &Monitor) -> Option<usize> {
    monitors
        .iter()
        .position(|m| m.name == wanted.name && m.rect == wanted.rect)
}
