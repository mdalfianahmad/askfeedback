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
        todo!()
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
    Fullscreen { strategy: Strategy },
    /// Every strategy failed; the window is windowed on the target (US-035-AC5).
    Windowed { tried: Vec<Strategy> },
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

/// Strategy order for a platform.
pub fn strategy_order(platform: Platform) -> Vec<Strategy> {
    let _ = platform;
    todo!()
}

/// True when the read-back monitor is the target and the window covers it within the tolerance.
pub fn matches_target(read_back: &ReadBack, target: &Monitor) -> bool {
    let _ = (read_back, target);
    todo!()
}

/// `fullscreen strategy=<a|b|c> result=<ok|mismatch> monitor=<name> size=<w>x<h> scale=<f>`
pub fn log_line(attempt: &Attempt) -> String {
    let _ = attempt;
    todo!()
}

/// Tries `order` on `target` until one reads back right.
pub fn enter_fullscreen<D: WindowDriver>(driver: &mut D, target: &Monitor, order: &[Strategy]) -> RunReport {
    let _ = (driver, target, order);
    todo!()
}
