//! The real window host for `qr_open`, over the Tauri app handle.

use tauri::webview::Color;
use tauri::{AppHandle, Manager, Runtime, WebviewUrl, WebviewWindowBuilder};

use super::spec::{QrWindowSpec, WindowHost};

pub struct TauriHost<'a, R: Runtime> {
    pub app: &'a AppHandle<R>,
}

impl<R: Runtime> WindowHost for TauriHost<'_, R> {
    fn exists(&self, label: &str) -> bool {
        self.app.get_webview_window(label).is_some()
    }

    fn focus(&mut self, label: &str) -> Result<(), String> {
        let w = self
            .app
            .get_webview_window(label)
            .ok_or("window not found")?;
        w.unminimize().map_err(|e| e.to_string())?;
        w.show().map_err(|e| e.to_string())?;
        w.set_focus().map_err(|e| e.to_string())
    }

    fn create(&mut self, spec: &QrWindowSpec) -> Result<(), String> {
        let (r, g, b) = spec.background;
        // No x/y at creation: on macOS a window created with a position is not placed on the
        // second display (Tauri issue 12167). Fullscreen moves it later.
        WebviewWindowBuilder::new(
            self.app,
            &spec.label,
            WebviewUrl::App(spec.route.clone().into()),
        )
        .title(&spec.title)
        .inner_size(spec.width, spec.height)
        .min_inner_size(spec.min_width, spec.min_height)
        .resizable(spec.resizable)
        .background_color(Color(r, g, b, 255))
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
    }
}
