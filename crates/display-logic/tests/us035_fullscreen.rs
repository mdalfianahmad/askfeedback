//! US-035 · Fullscreen QR on the extended display: monitor choice, strategy runner, log lines,
//! and the all-strategies-failed fallback.

mod common;

use common::{laptop, projector, tv_4k, FakeWindow, Mode};
use display_logic::{
    choose_target, enter_fullscreen, log_line, matches_target, strategy_order, Attempt, Monitor,
    Outcome, Platform, ReadBack, Rect, Strategy, SETTLE_POLLS,
};

use Strategy::{BorderlessCover as C, FullscreenOnMonitor as A, SimpleFullscreen as B};

fn mon(name: &str, x: i32, w: u32, h: u32, scale: f64) -> Monitor {
    Monitor::new(name, Rect::new(x, 0, w, h), scale)
}

// ---------- AC1: choose_target ----------

/// @covers US-035-AC1
#[test]
fn us035_ac1_two_monitors_returns_the_one_without_the_main_window() {
    let ms = vec![laptop(), projector()];
    assert_eq!(choose_target(&ms, Some(0), Some(0)), Some(1));
    assert_eq!(choose_target(&ms, Some(1), Some(1)), Some(0));
    assert_eq!(choose_target(&ms, Some(0), None), Some(1));
}

/// @covers US-035-AC1
#[test]
fn us035_ac1_three_monitors_prefers_the_qr_windows_monitor_when_it_is_not_main() {
    // monitor 1 is the largest, but the QR window already sits on monitor 2
    let ms = vec![
        laptop(),
        mon("Big", 5000, 3840, 2160, 1.0),
        mon("Small", 9000, 1280, 720, 1.0),
    ];
    assert_eq!(choose_target(&ms, Some(0), Some(2)), Some(2));
}

/// @covers US-035-AC1
#[test]
fn us035_ac1_three_monitors_qr_on_main_picks_the_largest_by_physical_area() {
    let ms = vec![
        laptop(),
        mon("Small", 5000, 1280, 720, 1.0),
        mon("Big", 9000, 3840, 2160, 1.0),
    ];
    assert_eq!(choose_target(&ms, Some(0), Some(0)), Some(2));
    // main in the middle of the list
    let ms = vec![
        mon("Big", -3840, 3840, 2160, 1.0),
        laptop(),
        mon("Small", 2880, 1280, 720, 1.0),
    ];
    assert_eq!(choose_target(&ms, Some(1), Some(1)), Some(0));
}

/// @covers US-035-AC1
#[test]
fn us035_ac1_ties_go_to_the_lowest_index() {
    let ms = vec![
        laptop(),
        mon("Left", 3000, 1920, 1080, 1.0),
        mon("Right", 5000, 1920, 1080, 1.0),
    ];
    assert_eq!(choose_target(&ms, Some(0), Some(0)), Some(1));
    let ms = vec![
        mon("Left", -1920, 1920, 1080, 1.0),
        mon("Right", 3000, 1920, 1080, 1.0),
        laptop(),
    ];
    assert_eq!(choose_target(&ms, Some(2), None), Some(0));
}

/// @covers US-035-AC1
#[test]
fn us035_ac1_mixed_scale_factors_compare_physical_not_logical_area() {
    // 2560x1440 at 1x is 2560x1440 logical; the 4K TV at 2x is only 1920x1080 logical,
    // but it is the larger display in physical pixels and must win.
    let ms = vec![laptop(), mon("QHD", 2880, 2560, 1440, 1.0), tv_4k()];
    assert_eq!(choose_target(&ms, Some(0), None), Some(2));
    // main on a 1.5x display, the target at 1x
    let ms = vec![
        mon("Laptop 150%", 0, 2880, 1620, 1.5),
        mon("Projector", 2880, 1920, 1080, 1.0),
    ];
    assert_eq!(choose_target(&ms, Some(0), Some(0)), Some(1));
}

/// @covers US-035-AC1
#[test]
fn us035_ac1_never_returns_main_when_another_monitor_exists_even_with_unknown_or_bad_indices() {
    let ms = vec![laptop(), projector()];
    // main unknown: largest wins
    assert_eq!(choose_target(&ms, None, None), Some(0));
    // qr index out of range is ignored
    assert_eq!(choose_target(&ms, Some(0), Some(7)), Some(1));
    // main index out of range: treated as unknown
    assert_eq!(choose_target(&ms, Some(9), Some(1)), Some(1));
}

// ---------- AC2: strategy runner ----------

/// @covers US-035-AC2
#[test]
fn us035_ac2_strategy_order_is_b_c_on_macos_and_a_c_elsewhere() {
    // (a) on macOS is tao Borderless = native-Spaces fullscreen, banned by the S1 non-negotiable (owner decision 2026-12-01)
    assert_eq!(strategy_order(Platform::MacOs), vec![B, C]);
    assert_eq!(strategy_order(Platform::Windows), vec![A, C]);
    assert_eq!(strategy_order(Platform::Linux), vec![A, C]);
    assert_eq!((A.code(), B.code(), C.code()), ("a", "b", "c"));
}

/// @covers US-035-AC2
#[test]
fn us035_ac2_strategy_a_calls_fullscreen_on_monitor_at_the_targets_centre_and_is_accepted() {
    let mut w = FakeWindow::new(vec![laptop(), projector()]);
    let report = enter_fullscreen(&mut w, &projector(), &[A, B, C]);
    assert_eq!(report.outcome, Outcome::Fullscreen { strategy: A });
    assert!(
        w.calls
            .contains(&"fullscreen_on_monitor(3840,540)".to_string()),
        "{:?}",
        w.calls
    );
    assert_eq!(w.window, projector().rect);
    assert_eq!(report.attempts.len(), 1);
}

/// @covers US-035-AC2
#[test]
fn us035_ac2_a_call_that_returned_ok_but_reads_back_wrong_is_a_failure_and_b_runs_move_then_simple_fullscreen(
) {
    let mut w = FakeWindow::new(vec![laptop(), projector()]).modes(
        Mode::WrongMonitor,
        Mode::Works,
        Mode::Works,
    );
    let report = enter_fullscreen(&mut w, &projector(), &[A, B, C]);
    assert_eq!(report.outcome, Outcome::Fullscreen { strategy: B });
    assert!(!report.attempts[0].ok);
    assert!(report.attempts[1].ok);
    // a was undone before b
    let undo_a = w
        .calls
        .iter()
        .position(|c| c == "fullscreen(false)")
        .expect("a reverted");
    let simple_on = w
        .calls
        .iter()
        .position(|c| c == "simple_fullscreen(true)")
        .expect("b ran");
    // b moved the window onto the target first (not created at x/y)
    let moved = w.calls[undo_a..simple_on]
        .iter()
        .find(|c| c.starts_with("position("))
        .expect("moved before b");
    let (x, y) = parse_pair(moved);
    assert!(
        projector().rect.contains(f64::from(x), f64::from(y)),
        "{moved} is not on the target"
    );
    assert!(undo_a < simple_on);
    assert_eq!(w.window, projector().rect);
}

/// @covers US-035-AC2
#[test]
fn us035_ac2_off_macos_b_is_never_tried_and_c_covers_the_target_borderless_and_on_top() {
    let mut w = FakeWindow::new(vec![laptop(), projector()]).modes(
        Mode::WrongMonitor,
        Mode::Works,
        Mode::Works,
    );
    let report = enter_fullscreen(&mut w, &projector(), &strategy_order(Platform::Windows));
    assert_eq!(report.outcome, Outcome::Fullscreen { strategy: C });
    assert!(
        !w.calls.iter().any(|c| c.starts_with("simple_fullscreen")),
        "{:?}",
        w.calls
    );
    assert!(!w.decorations);
    assert!(w.on_top);
    assert_eq!(w.window, projector().rect);
}

/// @covers US-035-AC2
#[test]
fn us035_ac2_read_back_within_2_physical_px_is_accepted_and_3_px_is_not() {
    let mut w = FakeWindow::new(vec![laptop(), projector()]).modes(
        Mode::Offset(2),
        Mode::Works,
        Mode::Works,
    );
    let r = enter_fullscreen(&mut w, &projector(), &[A]);
    assert_eq!(r.outcome, Outcome::Fullscreen { strategy: A });

    let mut w = FakeWindow::new(vec![laptop(), projector()]).modes(
        Mode::Offset(3),
        Mode::Works,
        Mode::Works,
    );
    let r = enter_fullscreen(&mut w, &projector(), &[A]);
    assert_eq!(r.outcome, Outcome::Windowed { tried: vec![A] });

    let mut w = FakeWindow::new(vec![laptop(), projector()]).modes(
        Mode::Offset(-3),
        Mode::Works,
        Mode::Offset(-2),
    );
    let r = enter_fullscreen(&mut w, &projector(), &[A, C]);
    assert_eq!(r.outcome, Outcome::Fullscreen { strategy: C });
}

/// @covers US-035-AC2
#[test]
fn us035_ac2_matches_target_checks_monitor_identity_position_and_size() {
    let t = projector();
    let ok = ReadBack {
        monitor: Some(t.clone()),
        window: t.rect,
    };
    assert!(matches_target(&ok, &t));
    let other_monitor = ReadBack {
        monitor: Some(laptop()),
        window: t.rect,
    };
    assert!(!matches_target(&other_monitor, &t));
    let unknown_monitor = ReadBack {
        monitor: None,
        window: t.rect,
    };
    assert!(!matches_target(&unknown_monitor, &t));
    let short = ReadBack {
        monitor: Some(t.clone()),
        window: Rect::new(2880, 0, 1920, 1077),
    };
    assert!(!matches_target(&short, &t));
    let tall_by_2 = ReadBack {
        monitor: Some(t.clone()),
        window: Rect::new(2880, -2, 1920, 1082),
    };
    assert!(matches_target(&tall_by_2, &t));
}

/// @covers US-035-AC2
#[test]
fn us035_ac2_a_call_that_errors_is_a_failure_and_the_next_strategy_runs() {
    let mut w =
        FakeWindow::new(vec![laptop(), projector()]).modes(Mode::Errors, Mode::Errors, Mode::Works);
    let r = enter_fullscreen(&mut w, &projector(), &[A, B, C]);
    assert_eq!(r.outcome, Outcome::Fullscreen { strategy: C });
    assert_eq!(
        r.attempts.iter().map(|a| a.ok).collect::<Vec<_>>(),
        vec![false, false, true]
    );
    assert!(r.attempts[0].error.is_some());
}

/// @covers US-035-AC2
#[test]
fn us035_ac2_waits_for_the_window_to_settle_but_not_forever() {
    let mut w = FakeWindow::new(vec![laptop(), projector()]).modes(
        Mode::Slow(SETTLE_POLLS - 1),
        Mode::Works,
        Mode::Works,
    );
    let r = enter_fullscreen(&mut w, &projector(), &[A]);
    assert_eq!(r.outcome, Outcome::Fullscreen { strategy: A });
    assert!(w.waited_ms > 0);

    let mut w = FakeWindow::new(vec![laptop(), projector()]).modes(
        Mode::Slow(SETTLE_POLLS),
        Mode::Works,
        Mode::Works,
    );
    let r = enter_fullscreen(&mut w, &projector(), &[A]);
    assert_eq!(r.outcome, Outcome::Windowed { tried: vec![A] });
}

// ---------- AC3: log lines ----------

/// @covers US-035-AC3
#[test]
fn us035_ac3_log_line_has_the_exact_format() {
    let ok = Attempt {
        strategy: A,
        ok: true,
        observed: Some(ReadBack {
            monitor: Some(projector()),
            window: projector().rect,
        }),
        error: None,
    };
    assert_eq!(
        log_line(&ok),
        "fullscreen strategy=a result=ok monitor=Projector size=1920x1080 scale=1"
    );
    let mismatch = Attempt {
        strategy: B,
        ok: false,
        observed: Some(ReadBack {
            monitor: Some(Monitor::new("Laptop", Rect::new(0, 0, 2880, 1620), 1.5)),
            window: Rect::new(0, 0, 2880, 1620),
        }),
        error: None,
    };
    assert_eq!(
        log_line(&mismatch),
        "fullscreen strategy=b result=mismatch monitor=Laptop size=2880x1620 scale=1.5"
    );
    let nothing = Attempt {
        strategy: C,
        ok: false,
        observed: None,
        error: Some("boom".into()),
    };
    assert_eq!(
        log_line(&nothing),
        "fullscreen strategy=c result=mismatch monitor=none size=0x0 scale=0"
    );
}

/// @covers US-035-AC3
#[test]
fn us035_ac3_one_log_line_per_attempt_in_order() {
    let mut w = FakeWindow::new(vec![laptop(), projector()]).modes(
        Mode::WrongMonitor,
        Mode::Works,
        Mode::Works,
    );
    let r = enter_fullscreen(&mut w, &projector(), &[A, B, C]);
    assert_eq!(
        r.log,
        vec![
            "fullscreen strategy=a result=mismatch monitor=Built-in Retina Display size=2880x1800 scale=2".to_string(),
            "fullscreen strategy=b result=ok monitor=Projector size=1920x1080 scale=1".to_string(),
        ]
    );
}

// ---------- AC5: every strategy fails ----------

/// @covers US-035-AC5
#[test]
fn us035_ac5_when_every_strategy_fails_the_window_stays_windowed_on_the_target_and_lists_what_was_tried(
) {
    let mut w = FakeWindow::new(vec![laptop(), projector()]).modes(
        Mode::WrongMonitor,
        Mode::Errors,
        Mode::Offset(10),
    );
    let r = enter_fullscreen(&mut w, &projector(), &[A, B, C]);
    assert_eq!(
        r.outcome,
        Outcome::Windowed {
            tried: vec![A, B, C]
        }
    );
    assert_eq!(r.log.len(), 3);
    // every strategy was undone: windowed, decorated, not on top
    assert!(!w.fullscreen && !w.simple);
    assert!(w.decorations);
    assert!(!w.on_top);
    // windowed on the target, at its earlier size (clamped to the target)
    let (cx, cy) = w.window.centre();
    assert!(
        projector().rect.contains(cx, cy),
        "window {:?} not on the target",
        w.window
    );
    assert!(w.window.width <= 1920 && w.window.height <= 1080);
    assert!(projector()
        .rect
        .contains(f64::from(w.window.x), f64::from(w.window.y)));
    assert_eq!(
        r.prior.as_ref().map(|p| p.window),
        Some(Rect::new(100, 100, 1120, 1600))
    );
}

/// @covers US-035-AC5
#[test]
fn us035_ac5_a_window_smaller_than_the_target_keeps_its_size_and_is_centred() {
    let big = mon("Big", 4000, 3840, 2160, 1.0);
    let mut w = FakeWindow::new(vec![laptop(), big.clone()]).modes(
        Mode::Errors,
        Mode::Errors,
        Mode::Errors,
    );
    let r = enter_fullscreen(&mut w, &big, &[A, C]);
    assert_eq!(r.outcome, Outcome::Windowed { tried: vec![A, C] });
    assert_eq!(
        w.window,
        Rect::new(4000 + (3840 - 1120) / 2, (2160 - 1600) / 2, 1120, 1600)
    );
}

fn parse_pair(call: &str) -> (i32, i32) {
    let inner = call.trim_start_matches("position(").trim_end_matches(')');
    let mut it = inner.split(',').map(|s| s.parse::<i32>().unwrap());
    (it.next().unwrap(), it.next().unwrap())
}

/// @covers US-035-AC2
#[test]
fn us035_ac2_on_macos_the_runner_never_uses_native_fullscreen_spaces() {
    let mut w = FakeWindow::new(vec![laptop(), projector()]);
    let r = enter_fullscreen(&mut w, &projector(), &strategy_order(Platform::MacOs));
    assert_eq!(r.outcome, Outcome::Fullscreen { strategy: B });
    assert!(
        !w.calls
            .iter()
            .any(|c| c.starts_with("fullscreen_on_monitor") || c == "fullscreen(true)"),
        "{:?}",
        w.calls
    );
}
