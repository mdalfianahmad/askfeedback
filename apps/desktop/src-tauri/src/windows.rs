//! Main-window behaviour: single instance (US-087-AC4), restored placement with the off-screen rule
//! (US-086-AC4), and closing QR windows on a 401 (US-009-AC1). The rules are plain functions over
//! small traits so `cargo test` covers them without a display.

/// A rectangle in physical pixels.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

impl Rect {
    fn contains(&self, px: i64, py: i64) -> bool {
        px >= self.x as i64 && py >= self.y as i64 && px < self.x as i64 + self.width as i64 && py < self.y as i64 + self.height as i64
    }
}

/// US-086-AC4: where the main window goes after its saved state is restored.
#[derive(Debug, PartialEq, Eq)]
pub enum Placement {
    Keep,
    /// Centred on the primary monitor at this top-left.
    CentreOnPrimary { x: i32, y: i32 },
}

/// Keep the restored window when its title strip is on some monitor; otherwise centre it on the primary.
pub fn placement(window: Rect, monitors: &[Rect], primary: Rect) -> Placement {
    if monitors.is_empty() {
        return Placement::Keep;
    }
    // Three points along the title strip: the window can be dragged if any of them is on a monitor.
    let y = window.y as i64 + 16;
    let x0 = window.x as i64;
    let w = window.width as i64;
    let points = [(x0 + 16.min(w / 2), y), (x0 + w / 2, y), (x0 + (w - 16).max(w / 2), y)];
    if points.iter().any(|&(px, py)| monitors.iter().any(|m| m.contains(px, py))) {
        return Placement::Keep;
    }
    let centre = |origin: i32, outer: u32, inner: u32| origin + ((outer as i64 - inner as i64) / 2).max(0) as i32;
    Placement::CentreOnPrimary {
        x: centre(primary.x, primary.width, window.width),
        y: centre(primary.y, primary.height, window.height),
    }
}

/// What the single-instance callback needs from the main window.
pub trait MainWindow {
    fn unminimize(&self);
    fn show(&self);
    fn set_focus(&self);
}

/// US-087-AC4: a second launch focuses the existing main window instead of opening another.
pub fn focus_existing(window: Option<&impl MainWindow>) {
    if let Some(w) = window {
        w.unminimize();
        w.show();
        w.set_focus();
    }
}

/// US-009-AC1: the windows `qr_close_all` closes.
pub fn qr_labels<'a>(labels: impl IntoIterator<Item = &'a str>) -> Vec<String> {
    labels.into_iter().filter(|l| l.starts_with("qr-")).map(str::to_string).collect()
}

// ---- Tauri wiring (thin) ----

use tauri::{Manager, Runtime, WebviewWindow};

impl<R: Runtime> MainWindow for WebviewWindow<R> {
    fn unminimize(&self) {
        let _ = WebviewWindow::unminimize(self);
    }
    fn show(&self) {
        let _ = WebviewWindow::show(self);
    }
    fn set_focus(&self) {
        let _ = WebviewWindow::set_focus(self);
    }
}

fn rect(pos: tauri::PhysicalPosition<i32>, size: tauri::PhysicalSize<u32>) -> Rect {
    Rect { x: pos.x, y: pos.y, width: size.width, height: size.height }
}

/// Restore the saved size and position, then apply the off-screen rule (US-086-AC4).
pub fn restore_main<R: Runtime>(window: &WebviewWindow<R>) {
    use tauri_plugin_window_state::{StateFlags, WindowExt};
    let _ = window.restore_state(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED);
    let (Ok(pos), Ok(size)) = (window.outer_position(), window.outer_size()) else { return };
    let monitors: Vec<Rect> = window
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| rect(*m.position(), *m.size()))
        .collect();
    let Some(primary) = window.primary_monitor().ok().flatten().map(|m| rect(*m.position(), *m.size())) else { return };
    if let Placement::CentreOnPrimary { x, y } = placement(rect(pos, size), &monitors, primary) {
        let _ = window.set_position(tauri::PhysicalPosition::new(x, y));
    }
}

/// US-087-AC4: the single-instance callback.
pub fn on_second_instance<R: Runtime>(app: &tauri::AppHandle<R>) {
    focus_existing(app.get_webview_window("main").as_ref());
}

/// US-009-AC1: close every QR window. JS wrapper: src/native/windows.ts.
#[tauri::command]
pub fn qr_close_all<R: Runtime>(app: tauri::AppHandle<R>) {
    let windows = app.webview_windows();
    for label in qr_labels(windows.keys().map(String::as_str)) {
        if let Some(w) = windows.get(&label) {
            let _ = w.close();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    const PRIMARY: Rect = Rect { x: 0, y: 0, width: 2560, height: 1600 };
    const RIGHT: Rect = Rect { x: 2560, y: 0, width: 1920, height: 1080 };

    /// @covers US-086-AC4
    #[test]
    fn us_086_ac4_window_on_an_existing_monitor_is_kept() {
        let w = Rect { x: 2700, y: 100, width: 1280, height: 800 };
        assert_eq!(placement(w, &[PRIMARY, RIGHT], PRIMARY), Placement::Keep);
        let w = Rect { x: 100, y: 80, width: 1280, height: 800 };
        assert_eq!(placement(w, &[PRIMARY, RIGHT], PRIMARY), Placement::Keep);
    }

    /// @covers US-086-AC4
    #[test]
    fn us_086_ac4_window_on_a_missing_monitor_is_centred_on_the_primary() {
        // saved on the right-hand monitor, which is no longer attached
        let w = Rect { x: 2700, y: 100, width: 1280, height: 800 };
        assert_eq!(placement(w, &[PRIMARY], PRIMARY), Placement::CentreOnPrimary { x: 640, y: 400 });
    }

    /// @covers US-086-AC4
    #[test]
    fn us_086_ac4_title_strip_off_screen_counts_as_off_screen() {
        // body overlaps the primary, but the title bar is above every monitor: unreachable by mouse
        let w = Rect { x: 100, y: -300, width: 1280, height: 800 };
        assert_eq!(placement(w, &[PRIMARY], PRIMARY), Placement::CentreOnPrimary { x: 640, y: 400 });
        // a monitor left of the primary (negative coordinates) is a real place
        let left = Rect { x: -1920, y: 0, width: 1920, height: 1080 };
        let w = Rect { x: -1800, y: 50, width: 1280, height: 800 };
        assert_eq!(placement(w, &[left, PRIMARY], PRIMARY), Placement::Keep);
    }

    /// @covers US-086-AC4
    #[test]
    fn us_086_ac4_no_monitors_reported_keeps_the_window() {
        let w = Rect { x: 100, y: 80, width: 1280, height: 800 };
        assert_eq!(placement(w, &[], PRIMARY), Placement::Keep);
    }

    /// @covers US-086-AC4
    #[test]
    fn us_086_ac4_window_larger_than_the_primary_is_pinned_to_its_corner() {
        let small = Rect { x: 0, y: 0, width: 1024, height: 640 };
        let w = Rect { x: 5000, y: 5000, width: 1280, height: 800 };
        assert_eq!(placement(w, &[small], small), Placement::CentreOnPrimary { x: 0, y: 0 });
    }

    #[derive(Default)]
    struct FakeWindow(RefCell<Vec<&'static str>>);
    impl MainWindow for FakeWindow {
        fn unminimize(&self) {
            self.0.borrow_mut().push("unminimize");
        }
        fn show(&self) {
            self.0.borrow_mut().push("show");
        }
        fn set_focus(&self) {
            self.0.borrow_mut().push("set_focus");
        }
    }

    /// @covers US-087-AC4
    #[test]
    fn us_087_ac4_second_launch_unminimizes_shows_and_focuses_the_main_window() {
        let w = FakeWindow::default();
        focus_existing(Some(&w));
        assert_eq!(*w.0.borrow(), vec!["unminimize", "show", "set_focus"]);
    }

    /// @covers US-087-AC4
    #[test]
    fn us_087_ac4_no_main_window_is_not_a_panic() {
        focus_existing(None::<&FakeWindow>);
    }

    /// @covers US-009-AC1
    #[test]
    fn us_009_ac1_qr_close_all_targets_only_qr_windows() {
        let labels = ["main", "qr-it_aaaaaaaaaaaaaaaaaaa1", "qr-it_b", "settings", "xqr-1"];
        assert_eq!(qr_labels(labels), vec!["qr-it_aaaaaaaaaaaaaaaaaaa1".to_string(), "qr-it_b".to_string()]);
    }
}
