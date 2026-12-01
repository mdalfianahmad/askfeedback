//! A fake window for the strategy runner: it simulates how each strategy can behave on real
//! hardware (works, errors, returns Ok but lands wrong, settles slowly) and records every call.
#![allow(dead_code)]

use display_logic::{Monitor, ReadBack, Rect, WindowDriver};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Mode {
    Works,
    /// The call returns an error.
    Errors,
    /// The call returns Ok but the window lands on monitor 0 (the main window's monitor).
    WrongMonitor,
    /// The call returns Ok but the window is offset by this many px in x.
    Offset(i32),
    /// Works, but the read-back shows the old bounds for this many polls first.
    Slow(u32),
}

pub struct FakeWindow {
    pub monitors: Vec<Monitor>,
    pub window: Rect,
    pub windowed: Option<Rect>,
    pub fullscreen: bool,
    pub simple: bool,
    pub decorations: bool,
    pub on_top: bool,
    pub a: Mode,
    pub b: Mode,
    pub c: Mode,
    pub calls: Vec<String>,
    pub waited_ms: u64,
    pending: Option<(Rect, u32)>,
}

pub fn laptop() -> Monitor {
    Monitor::new("Built-in Retina Display", Rect::new(0, 0, 2880, 1800), 2.0)
}
pub fn projector() -> Monitor {
    Monitor::new("Projector", Rect::new(2880, 0, 1920, 1080), 1.0)
}
pub fn tv_4k() -> Monitor {
    Monitor::new("LG TV", Rect::new(-3840, 0, 3840, 2160), 2.0)
}

impl FakeWindow {
    /// A 560x800 window on monitor 0.
    pub fn new(monitors: Vec<Monitor>) -> Self {
        Self {
            monitors,
            window: Rect::new(100, 100, 1120, 1600),
            windowed: None,
            fullscreen: false,
            simple: false,
            decorations: true,
            on_top: false,
            a: Mode::Works,
            b: Mode::Works,
            c: Mode::Works,
            calls: Vec::new(),
            waited_ms: 0,
            pending: None,
        }
    }

    pub fn modes(mut self, a: Mode, b: Mode, c: Mode) -> Self {
        self.a = a;
        self.b = b;
        self.c = c;
        self
    }

    pub fn monitor_at(&self, x: f64, y: f64) -> Option<Monitor> {
        self.monitors
            .iter()
            .find(|m| m.rect.contains(x, y))
            .cloned()
    }

    fn land(&mut self, mode: Mode, target: Rect) -> Result<(), String> {
        if self.windowed.is_none() {
            self.windowed = Some(self.window);
        }
        match mode {
            Mode::Errors => return Err("not supported".into()),
            Mode::Works => self.window = target,
            Mode::WrongMonitor => self.window = self.monitors[0].rect,
            Mode::Offset(dx) => {
                self.window = Rect::new(target.x + dx, target.y, target.width, target.height)
            }
            Mode::Slow(n) => self.pending = Some((target, n)),
        }
        Ok(())
    }

    fn restore(&mut self) {
        self.pending = None;
        if let Some(w) = self.windowed.take() {
            self.window = w;
        }
    }
}

impl WindowDriver for FakeWindow {
    fn set_fullscreen_on_monitor(&mut self, x: f64, y: f64) -> Result<(), String> {
        self.calls.push(format!("fullscreen_on_monitor({x},{y})"));
        let target = self
            .monitor_at(x, y)
            .map(|m| m.rect)
            .ok_or("no monitor at point")?;
        let r = self.land(self.a, target);
        self.fullscreen = r.is_ok();
        r
    }
    fn set_fullscreen(&mut self, on: bool) -> Result<(), String> {
        self.calls.push(format!("fullscreen({on})"));
        if !on && self.fullscreen {
            self.fullscreen = false;
            self.restore();
        }
        Ok(())
    }
    fn set_simple_fullscreen(&mut self, on: bool) -> Result<(), String> {
        self.calls.push(format!("simple_fullscreen({on})"));
        if on {
            let (cx, cy) = self.window.centre();
            let target = self
                .monitor_at(cx, cy)
                .map(|m| m.rect)
                .ok_or("window off-screen")?;
            let r = self.land(self.b, target);
            self.simple = r.is_ok();
            r
        } else {
            if self.simple {
                self.simple = false;
                self.restore();
            }
            Ok(())
        }
    }
    fn set_decorations(&mut self, on: bool) -> Result<(), String> {
        self.calls.push(format!("decorations({on})"));
        self.decorations = on;
        if on {
            self.restore();
        }
        Ok(())
    }
    fn set_always_on_top(&mut self, on: bool) -> Result<(), String> {
        self.calls.push(format!("always_on_top({on})"));
        self.on_top = on;
        Ok(())
    }
    fn set_position(&mut self, x: i32, y: i32) -> Result<(), String> {
        self.calls.push(format!("position({x},{y})"));
        self.window.x = x;
        self.window.y = y;
        Ok(())
    }
    fn set_size(&mut self, width: u32, height: u32) -> Result<(), String> {
        self.calls.push(format!("size({width},{height})"));
        if !self.decorations {
            // borderless cover: the size call completes strategy (c)
            let target = Rect::new(self.window.x, self.window.y, width, height);
            if self.windowed.is_none() {
                self.windowed = Some(Rect::new(100, 100, 1120, 1600));
            }
            return match self.c {
                Mode::Errors => Err("not supported".into()),
                Mode::Works => {
                    self.window = target;
                    Ok(())
                }
                Mode::WrongMonitor => {
                    self.window = self.monitors[0].rect;
                    Ok(())
                }
                Mode::Offset(dx) => {
                    self.window = Rect::new(target.x + dx, target.y, width, height);
                    Ok(())
                }
                Mode::Slow(n) => {
                    self.pending = Some((target, n));
                    Ok(())
                }
            };
        }
        self.window.width = width;
        self.window.height = height;
        Ok(())
    }
    fn read_back(&mut self) -> Result<ReadBack, String> {
        if let Some((rect, n)) = self.pending {
            if n == 0 {
                self.window = rect;
                self.pending = None;
            } else {
                self.pending = Some((rect, n - 1));
            }
        }
        let (cx, cy) = self.window.centre();
        Ok(ReadBack {
            monitor: self.monitor_at(cx, cy),
            window: self.window,
        })
    }
    fn wait(&mut self, ms: u64) {
        self.waited_ms += ms;
    }
}
