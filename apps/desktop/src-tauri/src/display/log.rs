//! The `fullscreen strategy=…` log (US-035-AC3): printed to stderr and kept for the
//! diagnostics screen, which shows the last lines because the owner cannot read a terminal.

use std::collections::VecDeque;

/// Lines kept for the diagnostics screen.
pub const KEPT_LINES: usize = 20;

#[derive(Default)]
pub struct DisplayLog {
    lines: VecDeque<String>,
}

impl DisplayLog {
    /// Records one attempt's line.
    pub fn push(&mut self, line: String) {
        eprintln!("{line}");
        self.lines.push_back(line);
        while self.lines.len() > KEPT_LINES {
            self.lines.pop_front();
        }
    }

    /// The kept lines, oldest first.
    pub fn lines(&self) -> Vec<String> {
        self.lines.iter().cloned().collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @covers US-035-AC3
    #[test]
    fn us035_ac3_every_attempt_line_is_kept_for_diagnostics_and_only_the_last_20() {
        let mut log = DisplayLog::default();
        assert!(log.lines().is_empty());
        log.push(
            "fullscreen strategy=a result=mismatch monitor=Built-in size=2880x1800 scale=2".into(),
        );
        log.push("fullscreen strategy=b result=ok monitor=Projector size=1920x1080 scale=1".into());
        assert_eq!(log.lines().len(), 2);
        assert!(log.lines()[0].contains("strategy=a"));
        for i in 0..25 {
            log.push(format!("line {i}"));
        }
        let lines = log.lines();
        assert_eq!(lines.len(), KEPT_LINES);
        assert_eq!(lines.first().map(String::as_str), Some("line 5"));
        assert_eq!(lines.last().map(String::as_str), Some("line 24"));
    }
}
