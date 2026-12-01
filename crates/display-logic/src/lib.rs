//! Pure display logic for the desktop app: monitor choice, fullscreen strategy runner and
//! watcher arrive in later sessions. This crate never depends on Tauri, so it tests on Linux CI.

/// Crate version, so the desktop crate can prove it links this library.
pub fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reports_its_version() {
        assert_eq!(version(), "0.1.0");
    }
}
