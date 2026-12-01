//! US-004: the workspace key lives only in the OS credential store (and in memory in the webview).
//! Service `org.askfeedback.desktop`; accounts `workspace-key` and `workspace-key-pending` (US-008-AC4).

use std::collections::HashMap;
use std::sync::Mutex;

use keyring::Entry;

use crate::redact::redact;

pub const SERVICE: &str = "org.askfeedback.desktop";
pub const ACCOUNT: &str = "workspace-key";
pub const PENDING_ACCOUNT: &str = "workspace-key-pending";

/// One cached `Entry` per account. Reusing the entry keeps the keyring mock backend consistent
/// (its credentials live on the entry) and costs nothing with the real OS stores.
#[derive(Default)]
pub struct CredentialStore {
    entries: Mutex<HashMap<&'static str, Entry>>,
}

/// Error text safe to show and log: any key-shaped run is replaced with `[key]`.
fn describe(e: keyring::Error) -> String {
    redact(&e.to_string())
}

impl CredentialStore {
    fn with_entry<T>(&self, account: &'static str, f: impl FnOnce(&Entry) -> Result<T, String>) -> Result<T, String> {
        let _ = (account, &f);
        Err("not implemented".into())
    }

    pub fn get(&self, account: &'static str) -> Result<Option<String>, String> {
        self.with_entry(account, |_| Ok(None))
    }

    pub fn set(&self, account: &'static str, value: &str) -> Result<(), String> {
        let _ = value;
        self.with_entry(account, |_| Ok(()))
    }

    pub fn delete(&self, account: &'static str) -> Result<(), String> {
        self.with_entry(account, |_| Ok(()))
    }
}

#[allow(dead_code)]
fn unused(e: keyring::Error) -> String {
    describe(e)
}

#[cfg(test)]
mod tests {
    use super::*;

    const FIXTURE: &str = "K7QM4TX9WR2D8HNB";
    const OTHER: &str = "2D8HNBK7QM4TX9WR";

    fn mock_store() -> CredentialStore {
        keyring::set_default_credential_builder(keyring::mock::default_credential_builder());
        CredentialStore::default()
    }

    /// @covers US-004-AC1
    #[test]
    fn us_004_ac1_service_and_account_names() {
        assert_eq!(SERVICE, "org.askfeedback.desktop");
        assert_eq!(ACCOUNT, "workspace-key");
        assert_eq!(PENDING_ACCOUNT, "workspace-key-pending");
    }

    /// @covers US-004-AC1
    #[test]
    fn us_004_ac1_get_before_set_is_none() {
        let s = mock_store();
        assert_eq!(s.get(ACCOUNT).unwrap(), None);
    }

    /// @covers US-004-AC1
    #[test]
    fn us_004_ac1_set_get_overwrite_delete() {
        let s = mock_store();
        s.set(ACCOUNT, FIXTURE).unwrap();
        assert_eq!(s.get(ACCOUNT).unwrap().as_deref(), Some(FIXTURE));
        s.set(ACCOUNT, OTHER).unwrap();
        assert_eq!(s.get(ACCOUNT).unwrap().as_deref(), Some(OTHER));
        s.delete(ACCOUNT).unwrap();
        assert_eq!(s.get(ACCOUNT).unwrap(), None);
        // deleting again is not an error (disconnect twice, or nothing stored)
        s.delete(ACCOUNT).unwrap();
    }

    /// @covers US-008-AC4
    #[test]
    fn us_008_ac4_pending_entry_is_separate_from_the_key() {
        let s = mock_store();
        s.set(ACCOUNT, FIXTURE).unwrap();
        s.set(PENDING_ACCOUNT, OTHER).unwrap();
        assert_eq!(s.get(ACCOUNT).unwrap().as_deref(), Some(FIXTURE));
        assert_eq!(s.get(PENDING_ACCOUNT).unwrap().as_deref(), Some(OTHER));
        s.delete(PENDING_ACCOUNT).unwrap();
        assert_eq!(s.get(PENDING_ACCOUNT).unwrap(), None);
        assert_eq!(s.get(ACCOUNT).unwrap().as_deref(), Some(FIXTURE));
    }

    /// @covers US-004-AC4
    #[test]
    fn us_004_ac4_store_errors_surface_as_text_without_the_key() {
        let s = mock_store();
        s.set(ACCOUNT, FIXTURE).unwrap();
        {
            let entries = s.entries.lock().unwrap();
            let mock: &keyring::mock::MockCredential = entries[ACCOUNT].get_credential().downcast_ref().unwrap();
            mock.set_error(keyring::Error::PlatformFailure(format!("locked while reading {FIXTURE}").into()));
        }
        let err = s.get(ACCOUNT).unwrap_err();
        assert!(err.contains("locked"), "{err}");
        assert!(!err.contains(FIXTURE), "{err}");
    }
}
