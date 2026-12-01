//! The real `WindowDriver`: a Tauri window. Every call is verified by the runner's read-back.

use display_logic::{Monitor, Platform, ReadBack, Rect, WindowDriver};
use tauri::{PhysicalPosition, PhysicalSize, Position, Runtime, Size, WebviewWindow};

/// The platform this build runs on (only macOS gets strategy b).
pub const PLATFORM: Platform = if cfg!(target_os = "macos") {
    Platform::MacOs
} else if cfg!(target_os = "windows") {
    Platform::Windows
} else {
    Platform::Linux
};

pub fn to_monitor(m: &tauri::Monitor) -> Monitor {
    let p = m.position();
    let s = m.size();
    Monitor {
        name: m.name().cloned().unwrap_or_else(|| "unnamed".to_string()),
        rect: Rect::new(p.x, p.y, s.width, s.height),
        scale: m.scale_factor(),
    }
}

pub struct TauriDriver<R: Runtime> {
    pub window: WebviewWindow<R>,
}

fn s<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

impl<R: Runtime> WindowDriver for TauriDriver<R> {
    fn set_fullscreen_on_monitor(&mut self, x: f64, y: f64) -> Result<(), String> {
        self.window
            .set_fullscreen_on_monitor(PhysicalPosition::new(x, y))
            .map_err(s)
    }
    fn set_fullscreen(&mut self, on: bool) -> Result<(), String> {
        self.window.set_fullscreen(on).map_err(s)
    }
    fn set_simple_fullscreen(&mut self, on: bool) -> Result<(), String> {
        self.window.set_simple_fullscreen(on).map_err(s)
    }
    fn set_decorations(&mut self, on: bool) -> Result<(), String> {
        self.window.set_decorations(on).map_err(s)
    }
    fn set_always_on_top(&mut self, on: bool) -> Result<(), String> {
        self.window.set_always_on_top(on).map_err(s)
    }
    fn set_position(&mut self, x: i32, y: i32) -> Result<(), String> {
        self.window
            .set_position(Position::Physical(PhysicalPosition::new(x, y)))
            .map_err(s)
    }
    fn set_size(&mut self, width: u32, height: u32) -> Result<(), String> {
        self.window
            .set_size(Size::Physical(PhysicalSize::new(width, height)))
            .map_err(s)
    }
    fn read_back(&mut self) -> Result<ReadBack, String> {
        let monitor = self
            .window
            .current_monitor()
            .map_err(s)?
            .map(|m| to_monitor(&m));
        let p = self.window.outer_position().map_err(s)?;
        let z = self.window.outer_size().map_err(s)?;
        Ok(ReadBack {
            monitor,
            window: Rect::new(p.x, p.y, z.width, z.height),
        })
    }
    fn wait(&mut self, ms: u64) {
        std::thread::sleep(std::time::Duration::from_millis(ms));
    }
}
