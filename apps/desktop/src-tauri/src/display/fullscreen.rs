//! `qr_fullscreen` / `qr_exit_fullscreen`, the watcher thread and the `qr-fullscreen-changed` event.

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use display_logic::{
    choose_target, enter_fullscreen, exit_rect, find_monitor, leave_fullscreen, strategy_order,
    Monitor, Outcome, ReadBack, Rect, Strategy, WatchAction, Watcher, WindowDriver, WATCH_POLL_MS,
};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewWindow};

use super::driver::{to_monitor, TauriDriver, PLATFORM};
use super::log::DisplayLog;

pub const FULLSCREEN_EVENT: &str = "qr-fullscreen-changed";

/// Payload of `qr-fullscreen-changed`.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FullscreenChanged {
    pub label: String,
    pub active: bool,
    pub monitor_name: Option<String>,
    pub strategy: Option<String>,
}

/// What `qr_fullscreen` returns to the QR window.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FullscreenResult {
    pub ok: bool,
    pub monitor_name: String,
    pub strategy: Option<String>,
    /// Strategy letters tried, in order (shown when every one failed, US-035-AC5).
    pub tried: Vec<String>,
}

struct Active {
    strategy: Strategy,
    monitor_name: String,
    prior: Option<ReadBack>,
    watch: u64,
}


/// Labels whose strategies are running right now. A second `qr_fullscreen` for the same label is refused
/// until the first finishes, so two threads never drive one window or overwrite its saved exit bounds.
#[derive(Default)]
pub struct EnterGate {
    entering: Mutex<HashSet<String>>,
}

/// Holds a label for the length of one run; dropping it (normal return, early `?`, panic) frees the label.
pub struct EnterGuard<'a> {
    gate: &'a EnterGate,
    label: String,
}

impl Drop for EnterGuard<'_> {
    fn drop(&mut self) {
        self.gate
            .entering
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .remove(&self.label);
    }
}

impl EnterGate {
    /// A guard when the caller may run the strategies; None when a run is already in progress.
    pub fn try_begin(&self, label: &str) -> Option<EnterGuard<'_>> {
        let fresh = self
            .entering
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .insert(label.to_string());
        fresh.then(|| EnterGuard { gate: self, label: label.to_string() })
    }
}

/// The guarded entry point `enter` runs through: `run` executes only if no run for `label` is in progress.
pub fn enter_with<T>(gate: &EnterGate, label: &str, run: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    let Some(_guard) = gate.try_begin(label) else {
        return Err("fullscreen is already starting".to_string());
    };
    run()
}

#[derive(Default)]
pub struct DisplayState {
    pub gate: EnterGate,
    active: Mutex<HashMap<String, Active>>,
    pub log: Mutex<DisplayLog>,
    next_watch: AtomicU64,
}

fn qr_window<R: Runtime>(app: &AppHandle<R>, label: &str) -> Result<WebviewWindow<R>, String> {
    if !label.starts_with("qr-") {
        return Err("not a QR window".into());
    }
    app.get_webview_window(label)
        .ok_or_else(|| "QR window not open".to_string())
}

fn monitors<R: Runtime>(w: &WebviewWindow<R>) -> Vec<Monitor> {
    w.available_monitors()
        .map(|ms| ms.iter().map(to_monitor).collect())
        .unwrap_or_default()
}

fn index_of<R: Runtime>(w: Option<&WebviewWindow<R>>, ms: &[Monitor]) -> Option<usize> {
    let m = w?.current_monitor().ok()??;
    find_monitor(ms, &to_monitor(&m))
}

fn emit<R: Runtime>(app: &AppHandle<R>, payload: FullscreenChanged) {
    let _ = app.emit(FULLSCREEN_EVENT, payload);
}

fn record(app: &AppHandle<impl Runtime>, lines: Vec<String>) {
    let state = app.state::<DisplayState>();
    let mut log = state
        .log
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    for line in lines {
        log.push(line);
    }
}

/// Runs the strategies for `label` on the chosen target. Blocking: call off the main thread.
pub fn enter<R: Runtime>(app: &AppHandle<R>, label: &str) -> Result<FullscreenResult, String> {
    let window = qr_window(app, label)?;
    // Marked "entering" before anything runs: a second call during the ~2.4 s of strategies is refused.
    enter_with(&app.state::<DisplayState>().gate, label, || enter_inner(app, label, window))
}

fn enter_inner<R: Runtime>(
    app: &AppHandle<R>,
    label: &str,
    window: WebviewWindow<R>,
) -> Result<FullscreenResult, String> {
    // Already fullscreen: report it, never re-run (that would overwrite the saved prior bounds).
    if let Some(a) = app
        .state::<DisplayState>()
        .active
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .get(label)
    {
        return Ok(FullscreenResult {
            ok: true,
            monitor_name: a.monitor_name.clone(),
            strategy: Some(a.strategy.code().to_string()),
            tried: Vec::new(),
        });
    }
    let ms = monitors(&window);
    let main = app.get_webview_window("main");
    let target_idx = choose_target(
        &ms,
        index_of(main.as_ref(), &ms),
        index_of(Some(&window), &ms),
    )
    .ok_or("no display found")?;
    let target = ms[target_idx].clone();
    let order = strategy_order(PLATFORM);
    let report = enter_fullscreen(
        &mut TauriDriver {
            window: window.clone(),
        },
        &target,
        &order,
    );
    record(app, report.log.clone());
    match report.outcome {
        Outcome::Fullscreen { strategy } => {
            let state = app.state::<DisplayState>();
            let watch = state.next_watch.fetch_add(1, Ordering::SeqCst);
            state
                .active
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .insert(
                    label.to_string(),
                    Active {
                        strategy,
                        monitor_name: target.name.clone(),
                        prior: report.prior,
                        watch,
                    },
                );
            emit(
                app,
                FullscreenChanged {
                    label: label.to_string(),
                    active: true,
                    monitor_name: Some(target.name.clone()),
                    strategy: Some(strategy.code().to_string()),
                },
            );
            spawn_watcher(
                app.clone(),
                label.to_string(),
                target.clone(),
                strategy,
                watch,
            );
            Ok(FullscreenResult {
                ok: true,
                monitor_name: target.name,
                strategy: Some(strategy.code().to_string()),
                tried: report
                    .attempts
                    .iter()
                    .map(|a| a.strategy.code().to_string())
                    .collect(),
            })
        }
        Outcome::Windowed { tried } => Ok(FullscreenResult {
            ok: false,
            monitor_name: target.name,
            strategy: None,
            tried: tried.iter().map(|s| s.code().to_string()).collect(),
        }),
    }
}

/// Leaves fullscreen for `label` (no-op if it is not fullscreen). Never focuses the QR window.
pub fn exit<R: Runtime>(app: &AppHandle<R>, label: &str) -> Result<(), String> {
    let state = app.state::<DisplayState>();
    let Some(active) = state
        .active
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .remove(label)
    else {
        return Ok(());
    };
    let window = qr_window(app, label)?;
    let ms = monitors(&window);
    let main = app.get_webview_window("main");
    let (prior_rect, prior_monitor) = match &active.prior {
        Some(p) => (p.window, p.monitor.as_ref()),
        // Unknown prior bounds: treat the old monitor as gone, so the window is centred on main.
        None => (Rect::new(0, 0, 560, 800), None),
    };
    let rect = exit_rect(prior_rect, prior_monitor, &ms, index_of(main.as_ref(), &ms));
    let mut driver = TauriDriver { window };
    leave_fullscreen(&mut driver, active.strategy, rect);
    emit(
        app,
        FullscreenChanged {
            label: label.to_string(),
            active: false,
            monitor_name: None,
            strategy: None,
        },
    );
    Ok(())
}

/// Undoes fullscreen before a QR window closes, so macOS shows the menu bar and Dock again.
pub fn forget<R: Runtime>(app: &AppHandle<R>, window: &WebviewWindow<R>) {
    let state = app.state::<DisplayState>();
    let removed = state
        .active
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .remove(window.label());
    if let Some(active) = removed {
        let mut driver = TauriDriver {
            window: window.clone(),
        };
        let here = driver
            .read_back()
            .map(|r| r.window)
            .unwrap_or(Rect::new(0, 0, 560, 800));
        leave_fullscreen(&mut driver, active.strategy, here);
        emit(
            app,
            FullscreenChanged {
                label: window.label().to_string(),
                active: false,
                monitor_name: None,
                strategy: None,
            },
        );
    }
}

fn still_watching<R: Runtime>(app: &AppHandle<R>, label: &str, watch: u64) -> bool {
    let state = app.state::<DisplayState>();
    let active = state
        .active
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    active.get(label).is_some_and(|a| a.watch == watch)
}

/// Polls the monitor list every 2 s while `label` is fullscreen (US-038).
fn spawn_watcher<R: Runtime>(
    app: AppHandle<R>,
    label: String,
    target: Monitor,
    strategy: Strategy,
    watch: u64,
) {
    std::thread::spawn(move || {
        let mut watcher = Watcher::new(target, strategy);
        loop {
            std::thread::sleep(Duration::from_millis(WATCH_POLL_MS));
            if !still_watching(&app, &label, watch) {
                return;
            }
            let ms: Vec<Monitor> = app
                .available_monitors()
                .map(|v| v.iter().map(to_monitor).collect())
                .unwrap_or_default();
            match watcher.poll(&ms) {
                WatchAction::Nothing => {}
                WatchAction::ExitToMain => {
                    let _ = exit(&app, &label);
                    return;
                }
                WatchAction::Rerun { strategy, target } => {
                    let Ok(window) = qr_window(&app, &label) else {
                        return;
                    };
                    let report =
                        enter_fullscreen(&mut TauriDriver { window }, &target, &[strategy]);
                    record(&app, report.log.clone());
                    if !matches!(report.outcome, Outcome::Fullscreen { .. }) {
                        let state = app.state::<DisplayState>();
                        state
                            .active
                            .lock()
                            .unwrap_or_else(std::sync::PoisonError::into_inner)
                            .remove(&label);
                        emit(
                            &app,
                            FullscreenChanged {
                                label: label.clone(),
                                active: false,
                                monitor_name: None,
                                strategy: None,
                            },
                        );
                        return;
                    }
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @covers US-035-AC1
    #[test]
    fn s1_review_gate_is_per_label_and_frees_on_drop() {
        let g = EnterGate::default();
        let first = g.try_begin("qr-a");
        assert!(first.is_some());
        assert!(g.try_begin("qr-a").is_none());
        assert!(g.try_begin("qr-b").is_some(), "another window is independent");
        drop(first);
        assert!(g.try_begin("qr-a").is_some());
    }

    /// @covers US-035-AC1
    #[test]
    fn s1_review_overlapping_enters_for_one_label_run_once_and_keep_the_first_exit_rect() {
        use std::sync::atomic::{AtomicUsize, Ordering};
        use std::sync::{Arc, Barrier};
        let gate = Arc::new(EnterGate::default());
        let saved: Arc<Mutex<Option<u32>>> = Arc::new(Mutex::new(None));
        let ran = Arc::new(AtomicUsize::new(0));
        let started = Arc::new(Barrier::new(2));
        let release = Arc::new(Barrier::new(2));
        let first = {
            let (gate, saved, ran, started, release) = (gate.clone(), saved.clone(), ran.clone(), started.clone(), release.clone());
            std::thread::spawn(move || {
                enter_with(&gate, "qr-a", || {
                    ran.fetch_add(1, Ordering::SeqCst);
                    started.wait(); // the strategies are running now
                    release.wait(); // ...until the second call has been refused
                    *saved.lock().unwrap() = Some(111); // the prior bounds this run read back
                    Ok(())
                })
            })
        };
        started.wait();
        let second = enter_with(&gate, "qr-a", || {
            ran.fetch_add(1, Ordering::SeqCst);
            *saved.lock().unwrap() = Some(999); // would overwrite the exit rect
            Ok(())
        });
        release.wait();
        assert!(first.join().unwrap().is_ok());
        assert!(second.is_err(), "the overlapping call is refused");
        assert_eq!(ran.load(Ordering::SeqCst), 1, "its strategies never ran");
        assert_eq!(*saved.lock().unwrap(), Some(111), "the saved exit rect is the first run's");
    }

    /// @covers US-035-AC1
    #[test]
    fn s1_review_a_failed_or_panicking_run_does_not_leave_the_label_locked() {
        let gate = EnterGate::default();
        assert!(enter_with::<()>(&gate, "qr-a", || Err("no display found".into())).is_err());
        assert!(enter_with(&gate, "qr-a", || Ok(1)).is_ok(), "after an Err the label is free");
        let caught = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _ = enter_with::<()>(&gate, "qr-a", || panic!("strategy panicked"));
        }));
        assert!(caught.is_err());
        assert!(enter_with(&gate, "qr-a", || Ok(2)).is_ok(), "after a panic the label is free");
    }
}
