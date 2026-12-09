mod credentials;
mod endpoint;
mod provider;
mod requests;
mod settings;

use std::sync::Arc;

use uuid::Uuid;

use crate::{
    contracts::{
        translation::{
            TranslationRequest, TranslationResult, TranslationSample, TranslationSettings,
            TranslationSettingsInput,
        },
        DesktopError, ErrorCode,
    },
    preferences::PreferencesStore,
};

use self::{provider::TranslationProvider, requests::Requests, settings::Settings};

const MAX_PARAGRAPH_CHARS: usize = 12_000;
const CONNECTION_SAMPLE: &str = "The light is on.";

pub(crate) struct TranslationService {
    settings: Arc<Settings>,
    provider: TranslationProvider,
    requests: Arc<Requests>,
}

impl TranslationService {
    pub(crate) fn new(preferences: Arc<PreferencesStore>, identifier: &str) -> Self {
        Self {
            settings: Arc::new(Settings::new(preferences, identifier)),
            provider: TranslationProvider::new(),
            requests: Arc::new(Requests::new()),
        }
    }

    pub(crate) async fn get_settings(&self) -> Result<TranslationSettings, DesktopError> {
        let settings = Arc::clone(&self.settings);
        blocking(move || settings.snapshot()).await
    }

    pub(crate) async fn save_settings(
        &self,
        input: TranslationSettingsInput,
    ) -> Result<TranslationSettings, DesktopError> {
        let settings = Arc::clone(&self.settings);
        let requests = Arc::clone(&self.requests);
        blocking(move || settings.save(input, |version| requests.invalidate_except(version))).await
    }

    pub(crate) async fn test_settings(
        &self,
        input: TranslationSettingsInput,
    ) -> Result<TranslationSample, DesktopError> {
        let settings = Arc::clone(&self.settings);
        let _permit = self
            .requests
            .permits
            .acquire()
            .await
            .map_err(|_| host_error())?;
        let prepared = blocking(move || settings.prepare_test(input)).await?;
        let sample = self
            .provider
            .translate(
                &prepared.config,
                prepared.secret.as_deref(),
                CONNECTION_SAMPLE,
            )
            .await?;
        Ok(TranslationSample { sample })
    }

    pub(crate) async fn translate(
        &self,
        input: TranslationRequest,
    ) -> Result<TranslationResult, DesktopError> {
        let id = request_id(&input.request_id)?;
        request_id(&input.settings_version)?;
        if input.text.trim().is_empty()
            || input.text.chars().take(MAX_PARAGRAPH_CHARS + 1).count() > MAX_PARAGRAPH_CHARS
        {
            return Err(DesktopError::new(ErrorCode::InvalidInput));
        }

        let mut registered = self.requests.register(id, input.settings_version.clone())?;
        let work = async {
            let _permit = self
                .requests
                .permits
                .acquire()
                .await
                .map_err(|_| host_error())?;
            let settings = Arc::clone(&self.settings);
            let prepared =
                blocking(move || settings.prepare_translation(&input.settings_version)).await?;
            let translation = self
                .provider
                .translate(&prepared.config, prepared.secret.as_deref(), &input.text)
                .await?;
            Ok(TranslationResult {
                request_id: input.request_id,
                translation,
            })
        };

        tokio::select! {
            biased;
            cancelled = &mut registered.cancel => Err(DesktopError::new(cancelled.unwrap_or(ErrorCode::Cancelled))),
            completed = work => completed,
        }
    }

    pub(crate) fn cancel(&self, id: &str) -> Result<(), DesktopError> {
        self.requests.cancel(request_id(id)?)
    }
}

fn request_id(value: &str) -> Result<Uuid, DesktopError> {
    Uuid::parse_str(value).map_err(|_| DesktopError::new(ErrorCode::InvalidInput))
}

async fn blocking<T: Send + 'static>(
    operation: impl FnOnce() -> Result<T, DesktopError> + Send + 'static,
) -> Result<T, DesktopError> {
    tauri::async_runtime::spawn_blocking(operation)
        .await
        .map_err(|_| host_error())?
}

fn host_error() -> DesktopError {
    DesktopError::new(ErrorCode::HostUnavailable)
}
