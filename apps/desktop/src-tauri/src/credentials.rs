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
    fn with_entry<T>(&self, account: &'static str, f: impl FnOnce(&Entry) -> Result<T, keyring::Error>) -> Result<T, String> {
        let mut entries = self.entries.lock().map_err(|_| "credential store lock poisoned".to_string())?;
        if !entries.contains_key(account) {
            entries.insert(account, Entry::new(SERVICE, account).map_err(describe)?);
        }
        f(&entries[account]).map_err(describe)
    }

    pub fn get(&self, account: &'static str) -> Result<Option<String>, String> {
        self.with_entry(account, |e| match e.get_password() {
            Ok(v) => Ok(Some(v)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(err) => Err(err),
        })
    }

    pub fn set(&self, account: &'static str, value: &str) -> Result<(), String> {
        self.with_entry(account, |e| e.set_password(value))
    }

    /// Deleting a missing entry is not an error.
    pub fn delete(&self, account: &'static str) -> Result<(), String> {
        self.with_entry(account, |e| match e.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(err) => Err(err),
        })
    }
}

// Thin commands (TESTING.md section 6). JS wrappers: src/native/credentials.ts.

#[tauri::command]
pub fn key_get(store: tauri::State<'_, CredentialStore>) -> Result<Option<String>, String> {
    store.get(ACCOUNT)
}

#[tauri::command]
pub fn key_set(store: tauri::State<'_, CredentialStore>, key: String) -> Result<(), String> {
    store.set(ACCOUNT, &key)
}

#[tauri::command]
pub fn key_delete(store: tauri::State<'_, CredentialStore>) -> Result<(), String> {
    store.delete(ACCOUNT)
}

#[tauri::command]
pub fn key_pending_get(store: tauri::State<'_, CredentialStore>) -> Result<Option<String>, String> {
    store.get(PENDING_ACCOUNT)
}

#[tauri::command]
pub fn key_pending_set(store: tauri::State<'_, CredentialStore>, key: String) -> Result<(), String> {
    store.set(PENDING_ACCOUNT, &key)
}

#[tauri::command]
pub fn key_pending_delete(store: tauri::State<'_, CredentialStore>) -> Result<(), String> {
    store.delete(PENDING_ACCOUNT)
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
