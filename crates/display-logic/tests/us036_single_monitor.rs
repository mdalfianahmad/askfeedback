//! US-036 · Fullscreen with no extended display.

mod common;

use common::{laptop, FakeWindow};
use display_logic::{choose_target, enter_fullscreen, strategy_order, Outcome, Platform, Strategy};

/// @covers US-036-AC1
#[test]
fn us036_ac1_one_monitor_returns_that_monitor() {
    let ms = vec![laptop()];
    assert_eq!(choose_target(&ms, Some(0), Some(0)), Some(0));
    assert_eq!(choose_target(&ms, Some(0), None), Some(0));
    assert_eq!(choose_target(&ms, None, None), Some(0));
}

/// @covers US-036-AC1
#[test]
fn us036_ac1_no_monitors_reported_returns_none() {
    assert_eq!(choose_target(&[], Some(0), Some(0)), None);
    assert_eq!(choose_target(&[], None, None), None);
}

/// @covers US-036-AC2
#[test]
fn us036_ac2_one_monitor_fullscreen_fills_the_screen_the_qr_window_is_on() {
    // Mirrored or duplicate mode is reported by the OS as one monitor.
    let ms = vec![laptop()];
    let target = choose_target(&ms, Some(0), Some(0)).expect("a target");
    let mut w = FakeWindow::new(ms.clone());
    let r = enter_fullscreen(&mut w, &ms[target], &strategy_order(Platform::MacOs));
    // macOS order is (b), (c): simple fullscreen fills the one screen
    assert_eq!(
        r.outcome,
        Outcome::Fullscreen {
            strategy: Strategy::SimpleFullscreen
        }
    );
    assert_eq!(w.window, laptop().rect);
    let mut w = FakeWindow::new(ms.clone());
    let r = enter_fullscreen(&mut w, &ms[target], &strategy_order(Platform::Windows));
    assert_eq!(
        r.outcome,
        Outcome::Fullscreen {
            strategy: Strategy::FullscreenOnMonitor
        }
    );
    assert_eq!(w.window, laptop().rect);
}
