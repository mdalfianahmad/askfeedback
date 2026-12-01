//! Keep the display awake while a session is open (US-039). One assertion for the whole app: acquired when the
//! host screen says a session is on show, released when it says not, and on every exit path (the handle's Drop,
//! `release()` at `RunEvent::Exit`).

use std::sync::Mutex;

/// Takes an OS assertion; dropping the returned handle gives it back.
pub trait Driver {
    fn acquire(&self) -> Result<Box<dyn Send>, String>;
}

/// The real driver: the `keepawake` crate (macOS IOKit assertion, Windows execution state).
pub struct SystemDriver;

impl Driver for SystemDriver {
    fn acquire(&self) -> Result<Box<dyn Send>, String> {
        keepawake::Builder::default()
            .display(true)
            .reason("A session is open")
            .app_name("Ask & Feedback")
            .app_reverse_domain("org.askfeedback.desktop")
            .create()
            .map(|h| Box::new(h) as Box<dyn Send>)
            .map_err(|e| e.to_string())
    }
}

pub struct KeepAwake<D: Driver> {
    driver: D,
    held: Mutex<Option<Box<dyn Send>>>,
}

impl<D: Driver> KeepAwake<D> {
    pub fn new(driver: D) -> Self {
        Self { driver, held: Mutex::new(None) }
    }

    /// Hold (`true`) or release (`false`) the assertion. Repeating a state changes nothing.
    pub fn set(&self, on: bool) -> Result<(), String> {
        let mut held = self.held.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        if on {
            if held.is_none() {
                *held = Some(self.driver.acquire()?);
            }
        } else {
            *held = None; // dropping the handle gives the assertion back
        }
        Ok(())
    }

    pub fn is_held(&self) -> bool {
        self.held.lock().unwrap_or_else(std::sync::PoisonError::into_inner).is_some()
    }

    /// Give the assertion back (quit).
    pub fn release(&self) {
        let _ = self.set(false);
    }
}

pub type SystemKeepAwake = KeepAwake<SystemDriver>;

impl Default for SystemKeepAwake {
    fn default() -> Self {
        Self::new(SystemDriver)
    }
}

/// `keepawake_set({on})`. JS wrapper: src/native/keepawake.ts.
#[tauri::command]
pub fn keepawake_set(state: tauri::State<'_, SystemKeepAwake>, on: bool) -> Result<(), String> {
    state.set(on)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;

    #[derive(Default, Clone)]
    struct Fake {
        taken: Arc<AtomicUsize>,
        live: Arc<AtomicUsize>,
        fail: Arc<std::sync::atomic::AtomicBool>,
    }
    struct Handle(Arc<AtomicUsize>);
    impl Drop for Handle {
        fn drop(&mut self) {
            self.0.fetch_sub(1, Ordering::SeqCst);
        }
    }
    impl Driver for Fake {
        fn acquire(&self) -> Result<Box<dyn Send>, String> {
            if self.fail.load(Ordering::SeqCst) {
                return Err("no assertion".into());
            }
            self.taken.fetch_add(1, Ordering::SeqCst);
            self.live.fetch_add(1, Ordering::SeqCst);
            Ok(Box::new(Handle(self.live.clone())))
        }
    }

    /// @covers US-039-AC1
    #[test]
    fn us_039_ac1_set_true_takes_one_assertion_and_repeating_it_takes_no_more() {
        let f = Fake::default();
        let k = KeepAwake::new(f.clone());
        k.set(true).unwrap();
        k.set(true).unwrap();
        assert!(k.is_held());
        assert_eq!(f.taken.load(Ordering::SeqCst), 1);
        assert_eq!(f.live.load(Ordering::SeqCst), 1);
    }

    /// @covers US-039-AC1
    #[test]
    fn us_039_ac1_set_false_gives_the_assertion_back_and_a_second_false_is_harmless() {
        let f = Fake::default();
        let k = KeepAwake::new(f.clone());
        k.set(true).unwrap();
        k.set(false).unwrap();
        k.set(false).unwrap();
        assert!(!k.is_held());
        assert_eq!(f.live.load(Ordering::SeqCst), 0);
        k.set(true).unwrap();
        assert_eq!(f.taken.load(Ordering::SeqCst), 2);
    }

    /// @covers US-039-AC1
    #[test]
    fn us_039_ac1_quit_releases_on_every_exit_path() {
        let f = Fake::default();
        let k = KeepAwake::new(f.clone());
        k.set(true).unwrap();
        k.release();
        assert_eq!(f.live.load(Ordering::SeqCst), 0);
        // Dropping the whole state (process teardown) also releases.
        let k2 = KeepAwake::new(f.clone());
        k2.set(true).unwrap();
        assert_eq!(f.live.load(Ordering::SeqCst), 1);
        drop(k2);
        assert_eq!(f.live.load(Ordering::SeqCst), 0);
    }

    /// @covers US-039-AC1
    #[test]
    fn us_039_ac1_a_failed_acquire_is_an_error_and_holds_nothing() {
        let f = Fake::default();
        f.fail.store(true, Ordering::SeqCst);
        let k = KeepAwake::new(f.clone());
        assert!(k.set(true).is_err());
        assert!(!k.is_held());
        f.fail.store(false, Ordering::SeqCst);
        k.set(true).unwrap();
        assert!(k.is_held());
    }
}
