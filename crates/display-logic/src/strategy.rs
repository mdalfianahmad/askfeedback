//! Fullscreen strategies, tried in order and verified by read-back (US-035-AC2, AC3, AC5).

use crate::geometry::{Monitor, Rect};

/// Read-back tolerance: position and size must match the target within this many physical px.
pub const READ_BACK_TOLERANCE_PX: u32 = 2;
/// Read-backs per strategy before it counts as a mismatch (the OS animates into fullscreen).
pub const SETTLE_POLLS: u32 = 8;
/// Wait before each read-back, in milliseconds.
pub const SETTLE_WAIT_MS: u64 = 150;

/// The fullscreen strategies of PRD 8.2.9, in their logged letters.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Strategy {
    /// (a) `set_fullscreen_on_monitor` at the target's centre.
    FullscreenOnMonitor,
    /// (b) macOS only: move onto the target, then `set_simple_fullscreen`.
    SimpleFullscreen,
    /// (c) borderless cover: no decorations, always on top, positioned and sized to the target.
    BorderlessCover,
}

impl Strategy {
    /// The letter used in logs and events: `a`, `b` or `c`.
    pub fn code(self) -> &'static str {
        match self {
            Strategy::FullscreenOnMonitor => "a",
            Strategy::SimpleFullscreen => "b",
            Strategy::BorderlessCover => "c",
        }
    }
}

/// The OS the app runs on. Only macOS gets strategy (b).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Platform {
    MacOs,
    Windows,
    Linux,
}

/// What the window reports about itself after a strategy: its monitor and outer bounds.
#[derive(Clone, Debug, PartialEq)]
pub struct ReadBack {
    pub monitor: Option<Monitor>,
    pub window: Rect,
}

/// The window operations the strategies are built from. The real driver wraps a Tauri window;
/// tests use a fake. All coordinates are physical pixels.
pub trait WindowDriver {
    fn set_fullscreen_on_monitor(&mut self, x: f64, y: f64) -> Result<(), String>;
    fn set_fullscreen(&mut self, on: bool) -> Result<(), String>;
    fn set_simple_fullscreen(&mut self, on: bool) -> Result<(), String>;
    fn set_decorations(&mut self, on: bool) -> Result<(), String>;
    fn set_always_on_top(&mut self, on: bool) -> Result<(), String>;
    fn set_position(&mut self, x: i32, y: i32) -> Result<(), String>;
    fn set_size(&mut self, width: u32, height: u32) -> Result<(), String>;
    fn read_back(&mut self) -> Result<ReadBack, String>;
    fn wait(&mut self, ms: u64);
}

/// One strategy attempt and what was read back after it.
#[derive(Clone, Debug, PartialEq)]
pub struct Attempt {
    pub strategy: Strategy,
    pub ok: bool,
    pub observed: Option<ReadBack>,
    pub error: Option<String>,
}

/// Where the window ended up.
#[derive(Clone, Debug, PartialEq)]
pub enum Outcome {
    Fullscreen {
        strategy: Strategy,
    },
    /// Every strategy failed; the window is windowed on the target (US-035-AC5).
    Windowed {
        tried: Vec<Strategy>,
    },
}

/// The result of [`enter_fullscreen`]: outcome, every attempt, one log line per attempt,
/// and the window as it was before any strategy ran (for exit).
#[derive(Clone, Debug, PartialEq)]
pub struct RunReport {
    pub outcome: Outcome,
    pub attempts: Vec<Attempt>,
    pub log: Vec<String>,
    pub prior: Option<ReadBack>,
}

/// Strategy order for a platform. Native macOS fullscreen Spaces are never a strategy, and on
/// macOS (a) is one: Tauri's `set_fullscreen_on_monitor` is tao `Fullscreen::Borderless`, which
/// calls `toggleFullScreen:` (owner decision 2026-12-01: macOS runs (b) then (c)).
pub fn strategy_order(platform: Platform) -> Vec<Strategy> {
    match platform {
        Platform::MacOs => vec![Strategy::SimpleFullscreen, Strategy::BorderlessCover],
        Platform::Windows | Platform::Linux => {
            vec![Strategy::FullscreenOnMonitor, Strategy::BorderlessCover]
        }
    }
}

fn within(a: i64, b: i64) -> bool {
    (a - b).unsigned_abs() <= u64::from(READ_BACK_TOLERANCE_PX)
}

fn rect_within(a: &Rect, b: &Rect) -> bool {
    within(a.x.into(), b.x.into())
        && within(a.y.into(), b.y.into())
        && within(a.width.into(), b.width.into())
        && within(a.height.into(), b.height.into())
}

/// True when the read-back monitor is the target (same name, bounds within tolerance) and the
/// window's outer bounds cover the target within [`READ_BACK_TOLERANCE_PX`].
pub fn matches_target(read_back: &ReadBack, target: &Monitor) -> bool {
    match &read_back.monitor {
        Some(m) => {
            m.name == target.name
                && rect_within(&m.rect, &target.rect)
                && rect_within(&read_back.window, &target.rect)
        }
        None => false,
    }
}

/// `fullscreen strategy=<a|b|c> result=<ok|mismatch> monitor=<name> size=<w>x<h> scale=<f>`,
/// describing what was read back after the attempt.
pub fn log_line(attempt: &Attempt) -> String {
    let result = if attempt.ok { "ok" } else { "mismatch" };
    let (name, w, h, scale) = match &attempt.observed {
        Some(rb) => match &rb.monitor {
            Some(m) => (m.name.as_str(), rb.window.width, rb.window.height, m.scale),
            None => ("none", rb.window.width, rb.window.height, 0.0),
        },
        None => ("none", 0, 0, 0.0),
    };
    format!(
        "fullscreen strategy={} result={result} monitor={name} size={w}x{h} scale={scale}",
        attempt.strategy.code()
    )
}

fn apply<D: WindowDriver>(
    driver: &mut D,
    strategy: Strategy,
    target: &Monitor,
) -> Result<(), String> {
    let t = target.rect;
    match strategy {
        Strategy::FullscreenOnMonitor => {
            let (cx, cy) = t.centre();
            driver.set_fullscreen_on_monitor(cx, cy)
        }
        Strategy::SimpleFullscreen => {
            // Never rely on creating a window at x/y on macOS (Tauri issue 12167): move it, then go fullscreen.
            let x = t.x + i32::try_from(t.width / 4).unwrap_or(0);
            let y = t.y + i32::try_from(t.height / 4).unwrap_or(0);
            driver.set_position(x, y)?;
            driver.wait(SETTLE_WAIT_MS);
            driver.set_simple_fullscreen(true)
        }
        Strategy::BorderlessCover => {
            driver.set_decorations(false)?;
            driver.set_always_on_top(true)?;
            driver.set_position(t.x, t.y)?;
            driver.set_size(t.width, t.height)
        }
    }
}

/// Undoes a strategy so the window is plain and windowed again.
pub(crate) fn revert<D: WindowDriver>(driver: &mut D, strategy: Strategy) {
    // Errors while undoing are ignored: the next step reads back and checks anyway.
    let _ = match strategy {
        Strategy::FullscreenOnMonitor => driver.set_fullscreen(false),
        Strategy::SimpleFullscreen => driver.set_simple_fullscreen(false),
        Strategy::BorderlessCover => driver
            .set_always_on_top(false)
            .and(driver.set_decorations(true)),
    };
}

fn settle<D: WindowDriver>(driver: &mut D, target: &Monitor) -> (bool, Option<ReadBack>) {
    let mut last = None;
    for _ in 0..SETTLE_POLLS {
        driver.wait(SETTLE_WAIT_MS);
        if let Ok(rb) = driver.read_back() {
            let ok = matches_target(&rb, target);
            last = Some(rb);
            if ok {
                return (true, last);
            }
        }
    }
    (false, last)
}

/// A window of `size` centred on `on`, shrunk to fit it.
pub(crate) fn centred(on: &Rect, width: u32, height: u32) -> Rect {
    let w = width.min(on.width);
    let h = height.min(on.height);
    Rect::new(
        on.x + i32::try_from((on.width - w) / 2).unwrap_or(0),
        on.y + i32::try_from((on.height - h) / 2).unwrap_or(0),
        w,
        h,
    )
}

/// Tries `order` on `target` until one reads back right. If none does, every strategy is undone
/// and the window is left windowed on the target at its earlier size (US-035-AC5).
pub fn enter_fullscreen<D: WindowDriver>(
    driver: &mut D,
    target: &Monitor,
    order: &[Strategy],
) -> RunReport {
    let prior = driver.read_back().ok();
    let mut attempts = Vec::new();
    let mut log = Vec::new();
    for &strategy in order {
        let (ok, observed, error) = match apply(driver, strategy, target) {
            Ok(()) => {
                let (ok, observed) = settle(driver, target);
                (ok, observed, None)
            }
            Err(e) => (false, driver.read_back().ok(), Some(e)),
        };
        let attempt = Attempt {
            strategy,
            ok,
            observed,
            error,
        };
        log.push(log_line(&attempt));
        attempts.push(attempt);
        if ok {
            return RunReport {
                outcome: Outcome::Fullscreen { strategy },
                attempts,
                log,
                prior,
            };
        }
        revert(driver, strategy);
    }
    let (w, h) = match &prior {
        Some(p) => (p.window.width, p.window.height),
        None => logical_qr_size(target.scale),
    };
    let r = centred(&target.rect, w, h);
    let _ = driver.set_position(r.x, r.y);
    let _ = driver.set_size(r.width, r.height);
    RunReport {
        outcome: Outcome::Windowed {
            tried: order.to_vec(),
        },
        attempts,
        log,
        prior,
    }
}

/// The QR window's default 560x800 logical size in physical px at `scale`.
pub fn logical_qr_size(scale: f64) -> (u32, u32) {
    let s = if scale.is_finite() && scale > 0.0 {
        scale
    } else {
        1.0
    };
    // Rounded and clamped: the values are small positive numbers.
    ((560.0 * s).round() as u32, (800.0 * s).round() as u32)
}
