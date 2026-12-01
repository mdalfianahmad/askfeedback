//! US-038 · Display unplugged or changed while fullscreen: the watcher's decisions.

mod common;

use common::{laptop, projector};
use display_logic::{Monitor, Rect, Strategy, WatchAction, Watcher, WATCH_POLL_MS};

fn feed(w: &mut Watcher, polls: &[Vec<Monitor>]) -> Vec<WatchAction> {
    polls.iter().map(|ms| w.poll(ms)).collect()
}

/// @covers US-038-AC1
#[test]
fn us038_ac1_target_disappearing_issues_exit_and_move_to_main_within_two_polls() {
    assert_eq!(WATCH_POLL_MS, 2000);
    let both = vec![laptop(), projector()];
    let only_laptop = vec![laptop()];
    let mut w = Watcher::new(projector(), Strategy::FullscreenOnMonitor);
    let actions = feed(
        &mut w,
        &[
            both.clone(),
            both.clone(),
            only_laptop.clone(),
            only_laptop.clone(),
        ],
    );
    // the display vanished between poll 2 and poll 3
    let first_exit = actions
        .iter()
        .position(|a| *a == WatchAction::ExitToMain)
        .expect("exit issued");
    assert!(
        first_exit <= 3,
        "exit issued {} polls after the unplug",
        first_exit - 1
    );
    assert_eq!(&actions[..2], &[WatchAction::Nothing, WatchAction::Nothing]);
    // issued once, not on every later poll
    assert_eq!(
        actions
            .iter()
            .filter(|a| **a == WatchAction::ExitToMain)
            .count(),
        1
    );
    // and nothing more even if the display comes back
    assert_eq!(w.poll(&both), WatchAction::Nothing);
}

/// @covers US-038-AC1
#[test]
fn us038_ac1_an_empty_monitor_list_is_a_failed_poll_not_an_unplug() {
    let mut w = Watcher::new(projector(), Strategy::SimpleFullscreen);
    assert_eq!(w.poll(&[]), WatchAction::Nothing);
    assert_eq!(w.poll(&[laptop(), projector()]), WatchAction::Nothing);
    assert_eq!(w.poll(&[laptop()]), WatchAction::ExitToMain);
}

/// @covers US-038-AC1
#[test]
fn us038_ac1_the_target_moving_in_the_desktop_layout_is_not_an_unplug() {
    let mut w = Watcher::new(projector(), Strategy::BorderlessCover);
    let moved = Monitor::new("Projector", Rect::new(-1920, 0, 1920, 1080), 1.0);
    assert_ne!(w.poll(&[laptop(), moved]), WatchAction::ExitToMain);
}

/// @covers US-038-AC2
#[test]
fn us038_ac2_a_target_whose_size_changes_reruns_the_chosen_strategy_once() {
    let mut w = Watcher::new(projector(), Strategy::SimpleFullscreen);
    let bigger = Monitor::new("Projector", Rect::new(2880, 0, 3840, 2160), 2.0);
    let actions = feed(
        &mut w,
        &[
            vec![laptop(), projector()],
            vec![laptop(), bigger.clone()],
            vec![laptop(), bigger.clone()],
        ],
    );
    assert_eq!(
        actions,
        vec![
            WatchAction::Nothing,
            WatchAction::Rerun {
                strategy: Strategy::SimpleFullscreen,
                target: bigger.clone()
            },
            WatchAction::Nothing,
        ]
    );
}

/// @covers US-038-AC2
#[test]
fn us038_ac2_size_unchanged_does_nothing_and_a_later_unplug_still_exits() {
    let mut w = Watcher::new(projector(), Strategy::FullscreenOnMonitor);
    let smaller = Monitor::new("Projector", Rect::new(2880, 0, 1280, 720), 1.0);
    assert_eq!(w.poll(&[laptop(), projector()]), WatchAction::Nothing);
    assert!(matches!(
        w.poll(&[laptop(), smaller]),
        WatchAction::Rerun { .. }
    ));
    assert_eq!(w.poll(&[laptop()]), WatchAction::ExitToMain);
}
