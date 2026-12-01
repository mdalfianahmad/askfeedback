//! US-004-AC3: log redaction. Any 16-character key-alphabet run (also in the dashed display form)
//! becomes `[key]` before a line is logged or shown.

pub fn redact(line: &str) -> String {
    line.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// @covers US-004-AC3
    #[test]
    fn us_004_ac3_fixture_key_is_redacted_in_every_form() {
        for key in ["K7QM-4TX9-WR2D-8HNB", "K7QM4TX9WR2D8HNB", "k7qm4tx9wr2d8hnb", "K7QM 4TX9 WR2D 8HNB"] {
            let out = redact(&format!("verify failed for {key} at relay"));
            assert_eq!(out, "verify failed for [key] at relay", "{key}");
            assert!(!out.contains("K7QM") && !out.to_uppercase().contains("8HNB"));
        }
    }

    /// @covers US-004-AC3
    #[test]
    fn us_004_ac3_short_runs_and_plain_text_are_kept() {
        // 15 characters is not a key; ordinary words and codes stay readable.
        let line = "code MN4K7Q run K7QM4TX9WR2D8HN ok: Credential store locked";
        assert_eq!(redact(line), line);
    }

    /// @covers US-004-AC3
    #[test]
    fn us_004_ac3_two_keys_in_one_line() {
        assert_eq!(redact("old=K7QM4TX9WR2D8HNB new=2D8H-NBK7-QM4T-X9WR"), "old=[key] new=[key]");
    }
}
