use url::{Host, Url};

use crate::contracts::{translation::TranslationConfig, DesktopError, ErrorCode};

const MAX_URL_BYTES: usize = 2048;
const MAX_MODEL_BYTES: usize = 256;
const MAX_LANGUAGE_BYTES: usize = 128;
const COMPLETIONS_PATH: &str = "/chat/completions";

pub(super) fn normalize(mut config: TranslationConfig) -> Result<TranslationConfig, DesktopError> {
    let address = config.base_url.trim();
    config.model = config.model.trim().to_owned();
    config.target_language = config.target_language.trim().to_owned();
    if address.len() > MAX_URL_BYTES
        || !valid_label(&config.model, MAX_MODEL_BYTES)
        || !valid_label(&config.target_language, MAX_LANGUAGE_BYTES)
    {
        return Err(invalid_input());
    }

    let mut url = Url::parse(address).map_err(|_| invalid_input())?;
    let loopback = match url.host() {
        Some(Host::Domain(host)) => host == "localhost",
        Some(Host::Ipv4(ip)) => ip.is_loopback(),
        Some(Host::Ipv6(ip)) => ip.is_loopback(),
        None => return Err(invalid_input()),
    };
    if (url.scheme() != "https" && !(url.scheme() == "http" && loopback))
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err(invalid_input());
    }
    let path = url.path().trim_end_matches('/');
    let endpoint = if path.ends_with(COMPLETIONS_PATH) {
        path.to_owned()
    } else {
        format!("{path}{COMPLETIONS_PATH}")
    };
    url.set_path(&endpoint);
    config.base_url = url.into();
    Ok(config)
}

fn valid_label(value: &str, limit: usize) -> bool {
    !value.is_empty() && value.len() <= limit && !value.chars().any(char::is_control)
}

fn invalid_input() -> DesktopError {
    DesktopError::new(ErrorCode::InvalidInput)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config(address: &str) -> TranslationConfig {
        TranslationConfig {
            base_url: address.into(),
            model: "example-model".into(),
            target_language: "简体中文".into(),
        }
    }

    #[test]
    fn equivalent_endpoints_have_one_canonical_address() {
        for address in [
            "https://EXAMPLE.COM:443/v1/",
            "https://example.com/v1/chat/completions",
        ] {
            let saved = normalize(config(address)).expect("valid endpoint");
            assert_eq!(saved.base_url, "https://example.com/v1/chat/completions");
        }
    }

    #[test]
    fn only_loopback_supports_plain_http_and_embedded_secrets_are_rejected() {
        assert!(normalize(config("http://[::1]:11434/v1")).is_ok());
        assert!(normalize(config("http://127.0.0.1:11434/v1")).is_ok());
        for address in [
            "http://lan.example/v1",
            "http://localhost.example/v1",
            "https://token@example.com/v1",
            "https://example.com/v1?key=value",
            "https://example.com/v1#fragment",
        ] {
            assert!(normalize(config(address)).is_err(), "{address}");
        }
    }
}
