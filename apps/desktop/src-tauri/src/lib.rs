//! Tauri shell. Commands stay thin; logic lives in `display-logic`.

pub mod display;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![display::commands::qr_open])
        .run(tauri::generate_context!())
        .expect("error while running Ask & Feedback");
}

#[cfg(test)]
mod tests {
    #[test]
    fn links_display_logic() {
        assert_eq!(display_logic::version(), "0.1.0");
    }
}
