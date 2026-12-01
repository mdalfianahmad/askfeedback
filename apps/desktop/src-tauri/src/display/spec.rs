//! The QR window: what `qr_open` creates, and open-or-focus (US-033-AC1, AC2).

/// What the main window asks for (`qr_open({itemId, kind, name, url})`).
#[derive(Clone, Debug, PartialEq)]
pub struct QrRequest {
    pub item_id: String,
    pub kind: String,
    pub name: String,
    pub url: String,
}

/// Everything needed to build the QR window.
#[derive(Clone, Debug, PartialEq)]
pub struct QrWindowSpec {
    pub label: String,
    pub title: String,
    /// Logical size.
    pub width: f64,
    pub height: f64,
    pub min_width: f64,
    pub min_height: f64,
    pub resizable: bool,
    /// RGB.
    pub background: (u8, u8, u8),
    /// App path the window loads, with the view's props in the query string.
    pub route: String,
}

/// Validates the request and builds the window spec.
/// Item ids become window labels: 1 to 64 of `A-Z a-z 0-9 _ -`.
pub fn qr_window_spec(req: &QrRequest) -> Result<QrWindowSpec, String> {
    let id_ok = !req.item_id.is_empty()
        && req.item_id.len() <= 64
        && req
            .item_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-');
    if !id_ok {
        return Err("invalid itemId".into());
    }
    if req.kind != "class" && req.kind != "event" {
        return Err("invalid kind".into());
    }
    let name = req.name.trim();
    if name.is_empty() {
        return Err("invalid name".into());
    }
    let url = tauri::Url::parse(&req.url).map_err(|_| "invalid url".to_string())?;
    if url.scheme() != "https" && url.scheme() != "http" {
        return Err("invalid url".into());
    }
    let mut route = tauri::Url::parse("http://app/qr").map_err(|e| e.to_string())?;
    route
        .query_pairs_mut()
        .append_pair("kind", &req.kind)
        .append_pair("name", name)
        .append_pair("url", &req.url);
    Ok(QrWindowSpec {
        label: format!("qr-{}", req.item_id),
        title: format!("QR code, {name}"),
        width: 560.0,
        height: 800.0,
        min_width: 400.0,
        min_height: 560.0,
        resizable: true,
        background: (0, 0, 0),
        route: format!("qr?{}", route.query().unwrap_or_default()),
    })
}

/// The window operations `qr_open` needs; the real host wraps the Tauri app handle.
pub trait WindowHost {
    fn exists(&self, label: &str) -> bool;
    fn focus(&mut self, label: &str) -> Result<(), String>;
    fn create(&mut self, spec: &QrWindowSpec) -> Result<(), String>;
}

/// Opens the QR window, or focuses it if it is already open. Returns the label.
pub fn open_or_focus<H: WindowHost>(host: &mut H, req: &QrRequest) -> Result<String, String> {
    let spec = qr_window_spec(req)?;
    if host.exists(&spec.label) {
        host.focus(&spec.label)?;
    } else {
        host.create(&spec)?;
    }
    Ok(spec.label)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn class_req() -> QrRequest {
        QrRequest {
            item_id: "it_aaaaaaaaaaaaaaaaaaa1".into(),
            kind: "class".into(),
            name: "Contracts 101, Tuesday evening".into(),
            url: "http://localhost:8787/c/MN4K7Q".into(),
        }
    }

    #[derive(Default)]
    struct FakeHost {
        open: Vec<String>,
        created: Vec<QrWindowSpec>,
        focused: Vec<String>,
    }

    impl WindowHost for FakeHost {
        fn exists(&self, label: &str) -> bool {
            self.open.iter().any(|l| l == label)
        }
        fn focus(&mut self, label: &str) -> Result<(), String> {
            self.focused.push(label.to_string());
            Ok(())
        }
        fn create(&mut self, spec: &QrWindowSpec) -> Result<(), String> {
            self.open.push(spec.label.clone());
            self.created.push(spec.clone());
            Ok(())
        }
    }

    /// @covers US-033-AC1
    #[test]
    fn us033_ac1_qr_window_is_labelled_sized_titled_and_black() {
        let spec = qr_window_spec(&class_req()).expect("valid");
        assert_eq!(spec.label, "qr-it_aaaaaaaaaaaaaaaaaaa1");
        assert_eq!(spec.title, "QR code, Contracts 101, Tuesday evening");
        assert_eq!((spec.width, spec.height), (560.0, 800.0));
        assert_eq!((spec.min_width, spec.min_height), (400.0, 560.0));
        assert!(spec.resizable);
        assert_eq!(spec.background, (0, 0, 0));
    }

    /// @covers US-033-AC1
    #[test]
    fn us033_ac1_the_route_carries_kind_name_and_url_encoded() {
        let mut req = class_req();
        req.name = "Q&A = fun? 100% #1".into();
        let spec = qr_window_spec(&req).expect("valid");
        assert!(spec.route.starts_with("qr?"), "{}", spec.route);
        let parsed = tauri::Url::parse(&format!("http://x/{}", spec.route)).expect("url");
        let pairs: Vec<(String, String)> = parsed
            .query_pairs()
            .map(|(k, v)| (k.into_owned(), v.into_owned()))
            .collect();
        assert_eq!(
            pairs,
            vec![
                ("kind".to_string(), "class".to_string()),
                ("name".to_string(), "Q&A = fun? 100% #1".to_string()),
                (
                    "url".to_string(),
                    "http://localhost:8787/c/MN4K7Q".to_string()
                ),
            ]
        );
        assert!(parsed.fragment().is_none());
    }

    /// @covers US-033-AC1
    #[test]
    fn us033_ac1_bad_requests_are_refused_and_nothing_is_created() {
        let bad = [
            QrRequest {
                item_id: "".into(),
                ..class_req()
            },
            QrRequest {
                item_id: "a b".into(),
                ..class_req()
            },
            QrRequest {
                item_id: "../main".into(),
                ..class_req()
            },
            QrRequest {
                item_id: "x".repeat(65),
                ..class_req()
            },
            QrRequest {
                kind: "survey".into(),
                ..class_req()
            },
            QrRequest {
                name: "   ".into(),
                ..class_req()
            },
            QrRequest {
                url: "javascript:alert(1)".into(),
                ..class_req()
            },
            QrRequest {
                url: "ftp://x/c/MN4K7Q".into(),
                ..class_req()
            },
        ];
        for req in bad {
            assert!(qr_window_spec(&req).is_err(), "{req:?} accepted");
            let mut host = FakeHost::default();
            assert!(open_or_focus(&mut host, &req).is_err());
            assert!(host.created.is_empty());
        }
        let event = QrRequest {
            kind: "event".into(),
            url: "https://ask.example.org/f/RT8W3H".into(),
            ..class_req()
        };
        assert!(qr_window_spec(&event).is_ok());
        let max_id = QrRequest {
            item_id: "x".repeat(64),
            ..class_req()
        };
        assert!(qr_window_spec(&max_id).is_ok());
    }

    /// @covers US-033-AC2
    #[test]
    fn us033_ac2_pressing_show_qr_code_again_focuses_the_existing_window() {
        let mut host = FakeHost::default();
        assert_eq!(
            open_or_focus(&mut host, &class_req()),
            Ok("qr-it_aaaaaaaaaaaaaaaaaaa1".to_string())
        );
        assert_eq!(
            open_or_focus(&mut host, &class_req()),
            Ok("qr-it_aaaaaaaaaaaaaaaaaaa1".to_string())
        );
        assert_eq!(host.created.len(), 1);
        assert_eq!(host.focused, vec!["qr-it_aaaaaaaaaaaaaaaaaaa1".to_string()]);
        // a different item gets its own window
        let other = QrRequest {
            item_id: "it_aaaaaaaaaaaaaaaaaaa2".into(),
            ..class_req()
        };
        open_or_focus(&mut host, &other).expect("opens");
        assert_eq!(host.created.len(), 2);
    }
}
