#[cfg(any(target_os = "macos", test))]
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::contracts::{DesktopError, ErrorCode};

#[cfg(any(target_os = "macos", test))]
#[derive(Deserialize, Serialize)]
struct BoundCredential {
    endpoint: String,
    secret: String,
}

#[cfg(any(target_os = "macos", test))]
fn secret_for_endpoint(value: &[u8], endpoint: &str) -> Result<String, DesktopError> {
    let bound: BoundCredential = serde_json::from_slice(value)
        .map_err(|_| DesktopError::new(ErrorCode::CredentialReentryRequired))?;
    if bound.endpoint != endpoint {
        return Err(DesktopError::new(ErrorCode::CredentialReentryRequired));
    }
    Ok(bound.secret)
}

#[cfg(target_os = "macos")]
pub(super) struct Credentials {
    service: String,
}

#[cfg(not(target_os = "macos"))]
pub(super) struct Credentials;

impl Credentials {
    pub(super) fn new(identifier: &str) -> Self {
        #[cfg(target_os = "macos")]
        return Self {
            service: format!("{identifier}.translation"),
        };
        #[cfg(not(target_os = "macos"))]
        {
            let _ = identifier;
            Self
        }
    }

    #[cfg(target_os = "macos")]
    pub(super) fn write(
        &self,
        account: Uuid,
        endpoint: &str,
        secret: String,
    ) -> Result<(), DesktopError> {
        let value = serde_json::to_vec(&BoundCredential {
            endpoint: endpoint.into(),
            secret,
        })
        .map_err(|_| unavailable())?;
        security_framework::passwords::set_generic_password(
            &self.service,
            &account.to_string(),
            &value,
        )
        .map_err(|_| unavailable())
    }

    #[cfg(target_os = "macos")]
    pub(super) fn read(&self, account: Uuid, endpoint: &str) -> Result<String, DesktopError> {
        let password = security_framework::passwords::generic_password(
            security_framework::passwords::PasswordOptions::new_generic_password(
                &self.service,
                &account.to_string(),
            ),
        )
        .map_err(|_| unavailable())?;
        secret_for_endpoint(&password, endpoint)
    }

    #[cfg(target_os = "macos")]
    pub(super) fn delete(&self, account: Uuid) -> Result<(), DesktopError> {
        const ITEM_NOT_FOUND: i32 = -25300;
        match security_framework::passwords::delete_generic_password(
            &self.service,
            &account.to_string(),
        ) {
            Ok(()) => Ok(()),
            Err(error) if error.code() == ITEM_NOT_FOUND => Ok(()),
            Err(_) => Err(unavailable()),
        }
    }

    #[cfg(not(target_os = "macos"))]
    pub(super) fn write(
        &self,
        _account: Uuid,
        _endpoint: &str,
        _secret: String,
    ) -> Result<(), DesktopError> {
        Err(unavailable())
    }

    #[cfg(not(target_os = "macos"))]
    pub(super) fn read(&self, _account: Uuid, _endpoint: &str) -> Result<String, DesktopError> {
        Err(unavailable())
    }

    #[cfg(not(target_os = "macos"))]
    pub(super) fn delete(&self, _account: Uuid) -> Result<(), DesktopError> {
        Err(unavailable())
    }
}

fn unavailable() -> DesktopError {
    DesktopError::new(ErrorCode::CredentialUnavailable)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_bound_endpoint_can_read_the_secret() {
        let endpoint = "https://example.test/v1/chat/completions";
        let value = serde_json::to_vec(&BoundCredential {
            endpoint: endpoint.into(),
            secret: "fixture-key".into(),
        })
        .expect("encode credential");
        assert_eq!(
            secret_for_endpoint(&value, endpoint).expect("bound key"),
            "fixture-key"
        );
        assert!(
            secret_for_endpoint(&value, "https://example.test/other/chat/completions").is_err()
        );
        assert!(secret_for_endpoint(&value, "https://alternate.test/v1/chat/completions").is_err());
        assert!(secret_for_endpoint(b"old-unbound-fixture", endpoint).is_err());
    }
}
