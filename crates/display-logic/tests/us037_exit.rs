//! US-037 · Exit fullscreen: where the window goes back to.

mod common;

use common::{laptop, projector, FakeWindow};
use display_logic::{
    enter_fullscreen, exit_rect, leave_fullscreen, strategy_order, Monitor, Outcome, Platform,
    Rect, Strategy,
};

/// @covers US-037-AC4
#[test]
fn us037_ac4_returns_to_the_prior_position_and_size_when_that_monitor_is_still_there() {
    let prior = Rect::new(3000, 120, 1120, 1600);
    let ms = vec![laptop(), projector()];
    assert_eq!(exit_rect(prior, Some(&projector()), &ms, Some(0)), prior);
}

/// @covers US-037-AC4
#[test]
fn us037_ac4_prior_monitor_gone_centres_on_the_main_windows_monitor_at_560x800_logical() {
    let prior = Rect::new(3000, 120, 560, 800);
    // projector unplugged; main window on the 2x laptop: 560x800 logical is 1120x1600 physical
    let ms = vec![laptop()];
    assert_eq!(
        exit_rect(prior, Some(&projector()), &ms, Some(0)),
        Rect::new((2880 - 1120) / 2, (1800 - 1600) / 2, 1120, 1600)
    );
    // main on a 1x display at a negative offset
    let left = Monitor::new("Left", Rect::new(-1920, 0, 1920, 1080), 1.0);
    let ms = vec![laptop(), left];
    assert_eq!(
        exit_rect(prior, Some(&projector()), &ms, Some(1)),
        Rect::new(-1920 + (1920 - 560) / 2, (1080 - 800) / 2, 560, 800)
    );
}

/// @covers US-037-AC4
#[test]
fn us037_ac4_a_monitor_with_the_same_name_but_new_bounds_counts_as_gone() {
    let prior = Rect::new(3000, 120, 560, 800);
    let moved = Monitor::new("Projector", Rect::new(-1920, 0, 1920, 1080), 1.0);
    let ms = vec![laptop(), moved];
    assert_eq!(
        exit_rect(prior, Some(&projector()), &ms, Some(0)),
        Rect::new(880, 100, 1120, 1600)
    );
}

/// @covers US-037-AC4
#[test]
fn us037_ac4_unknown_main_monitor_or_prior_monitor_falls_back_safely() {
    let prior = Rect::new(3000, 120, 560, 800);
    // main unknown: the first monitor
    assert_eq!(
        exit_rect(prior, Some(&projector()), &[laptop()], None),
        Rect::new(880, 100, 1120, 1600)
    );
    // prior monitor unknown: treat as gone
    assert_eq!(
        exit_rect(prior, None, &[laptop()], Some(0)),
        Rect::new(880, 100, 1120, 1600)
    );
    // no monitors reported at all: leave the window where it was
    assert_eq!(exit_rect(prior, Some(&projector()), &[], Some(0)), prior);
}

/// @covers US-037-AC4
#[test]
fn us037_ac4_leave_fullscreen_undoes_the_strategy_and_restores_the_window() {
    for (platform, a, c) in [
        (Platform::MacOs, common::Mode::Works, common::Mode::Works),
        (Platform::Windows, common::Mode::Errors, common::Mode::Works),
    ] {
        let mut w = FakeWindow::new(vec![laptop(), projector()]).modes(a, common::Mode::Works, c);
        let r = enter_fullscreen(&mut w, &projector(), &strategy_order(platform));
        let Outcome::Fullscreen { strategy } = r.outcome else {
            panic!("not fullscreen")
        };
        let prior = r.prior.expect("prior").window;
        let back = exit_rect(prior, Some(&laptop()), &w.monitors.clone(), Some(0));
        leave_fullscreen(&mut w, strategy, back);
        assert!(!w.fullscreen && !w.simple, "{strategy:?} still fullscreen");
        assert!(w.decorations && !w.on_top, "{strategy:?} still borderless");
        assert_eq!(w.window, prior, "{strategy:?}");
    }
    let _ = Strategy::BorderlessCover;
}
