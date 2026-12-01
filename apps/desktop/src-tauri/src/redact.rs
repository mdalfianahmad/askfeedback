//! US-004-AC3: log redaction. Any 16-character key-alphabet run (also in the dashed display form)
//! becomes `[key]` before a line is logged or shown.

const ALPHABET: &str = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const KEY_LENGTH: usize = 16;

/// A character that normalises into the key alphabet (SC-2: case-insensitive, O/I/L accepted).
fn is_key_char(c: char) -> bool {
    let u = c.to_ascii_uppercase();
    u.is_ascii() && (ALPHABET.contains(u) || matches!(u, 'O' | 'I' | 'L'))
}

struct Token {
    start: usize,
    end: usize,
    key_chars: usize,
    has_dash: bool,
}

/// Same rule as `redactKeys` in packages/shared: a run of key characters and dashes holding 16 or more
/// key characters is redacted whole (catches keys glued to neighbouring letters); a run of at least four
/// space-separated tokens whose inner tokens have exactly 4 characters (first and last at least 4) is a
/// spaced key and is redacted whole.
pub fn redact(line: &str) -> String {
    let mut tokens: Vec<Token> = Vec::new();
    let mut current: Option<Token> = None;
    for (i, c) in line.char_indices() {
        if is_key_char(c) || c == '-' {
            let t = current.get_or_insert(Token { start: i, end: i, key_chars: 0, has_dash: false });
            t.end = i + c.len_utf8();
            if c == '-' {
                t.has_dash = true;
            } else {
                t.key_chars += 1;
            }
        } else if let Some(t) = current.take() {
            tokens.push(t);
        }
    }
    if let Some(t) = current.take() {
        tokens.push(t);
    }

    let marked: Vec<bool> = tokens.iter().map(|t| t.key_chars >= KEY_LENGTH).collect();
    let mut ranges: Vec<(usize, usize)> = tokens.iter().zip(&marked).filter(|(_, m)| **m).map(|(t, _)| (t.start, t.end)).collect();
    let spaced = |i: usize| !marked[i] && !tokens[i].has_dash && tokens[i].end - tokens[i].start >= 4;
    let len = |i: usize| tokens[i].end - tokens[i].start;
    let mut s = 0;
    while s < tokens.len() {
        if spaced(s) {
            let mut j = s;
            while (j == s || len(j) == 4)
                && j + 1 < tokens.len()
                && tokens[j + 1].start == tokens[j].end + 1
                && line.as_bytes()[tokens[j].end] == b' '
                && spaced(j + 1)
            {
                j += 1;
            }
            if j - s + 1 >= 4 {
                ranges.push((tokens[s].start, tokens[j].end));
                s = j + 1;
                continue;
            }
        }
        s += 1;
    }
    ranges.sort();
    let mut out = String::with_capacity(line.len());
    let mut at = 0;
    for (from, to) in ranges {
        out.push_str(&line[at..from]);
        out.push_str("[key]");
        at = to;
    }
    out.push_str(&line[at..]);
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
