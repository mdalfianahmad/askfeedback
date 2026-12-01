//! US-004-AC3: log redaction. Any 16-character key-alphabet run (also in the dashed display form)
//! becomes `[key]` before a line is logged or shown.

const ALPHABET: &str = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const KEY_LENGTH: usize = 16;

/// A character that normalises into the key alphabet (SC-2: case-insensitive, O/I/L accepted).
fn is_key_char(c: char) -> bool {
    let u = c.to_ascii_uppercase();
    u.is_ascii() && (ALPHABET.contains(u) || matches!(u, 'O' | 'I' | 'L'))
}

/// Length in bytes of a key starting at `s`, plain or grouped by four with `-` or a space.
fn key_at(s: &str) -> Option<usize> {
    let mut count = 0;
    let mut chars = s.char_indices().peekable();
    while let Some((i, c)) = chars.next() {
        if is_key_char(c) {
            count += 1;
            if count == KEY_LENGTH {
                // Extend to the end of the alphanumeric run so a longer token is redacted whole.
                let mut end = i + c.len_utf8();
                for (j, d) in s[end..].char_indices() {
                    if d.is_ascii_alphanumeric() {
                        continue;
                    }
                    end += j;
                    return Some(end);
                }
                return Some(s.len());
            }
        } else if (c == '-' || c == ' ') && count % 4 == 0 && count > 0 {
            match chars.peek() {
                Some(&(_, n)) if is_key_char(n) => {}
                _ => return None,
            }
        } else {
            return None;
        }
    }
    None
}

pub fn redact(line: &str) -> String {
    let mut out = String::with_capacity(line.len());
    let mut i = 0;
    let mut prev_alnum = false;
    while i < line.len() {
        let rest = &line[i..];
        let c = rest.chars().next().unwrap();
        if !prev_alnum && is_key_char(c) {
            if let Some(len) = key_at(rest) {
                out.push_str("[key]");
                i += len;
                prev_alnum = false;
                continue;
            }
        }
        out.push(c);
        prev_alnum = c.is_ascii_alphanumeric();
        i += c.len_utf8();
    }
    out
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
    fn us_004_ac3_key_glued_to_adjacent_letters_is_redacted() {
        assert_eq!(redact("UK7QM4TX9WR2D8HNB"), "U[key]");
        assert_eq!(redact("keyK7QM-4TX9-WR2D-8HNB"), "[key]");
        assert_eq!(redact("keyK7QM 4TX9 WR2D 8HNB"), "[key]");
        assert_eq!(redact("xK7QM4TX9WR2D8HNBx done"), "[key] done");
        assert_eq!(redact("error=K7QM4TX9WR2D8HNB;"), "error=[key];");
    }

    /// @covers US-004-AC3
    #[test]
    fn us_004_ac3_two_keys_in_one_line() {
        assert_eq!(redact("old=K7QM4TX9WR2D8HNB new=2D8H-NBK7-QM4T-X9WR"), "old=[key] new=[key]");
    }
}
