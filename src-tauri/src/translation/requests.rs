use std::{
    collections::{HashMap, VecDeque},
    sync::{Mutex, MutexGuard},
};

use tokio::sync::{oneshot, Semaphore};
use uuid::Uuid;

use crate::contracts::{DesktopError, ErrorCode};

const MAX_PARALLEL: usize = 3;
const MAX_REGISTERED: usize = 64;
const MAX_EARLY_CANCELLATIONS: usize = 128;

struct Pending {
    version: String,
    cancel: Option<oneshot::Sender<ErrorCode>>,
}

#[derive(Default)]
struct Registry {
    pending: HashMap<Uuid, Pending>,
    early_cancellations: VecDeque<Uuid>,
}

pub(super) struct Requests {
    pub permits: Semaphore,
    registry: Mutex<Registry>,
}

pub(super) struct RegisteredRequest<'a> {
    owner: &'a Requests,
    id: Uuid,
    pub cancel: oneshot::Receiver<ErrorCode>,
}

impl Drop for RegisteredRequest<'_> {
    fn drop(&mut self) {
        if let Ok(mut registry) = self.owner.lock() {
            registry.pending.remove(&self.id);
        }
    }
}

impl Requests {
    pub fn new() -> Self {
        Self {
            permits: Semaphore::new(MAX_PARALLEL),
            registry: Mutex::new(Registry::default()),
        }
    }

    pub fn register(
        &self,
        id: Uuid,
        version: String,
    ) -> Result<RegisteredRequest<'_>, DesktopError> {
        let mut registry = self.lock()?;
        if let Some(index) = registry
            .early_cancellations
            .iter()
            .position(|item| *item == id)
        {
            registry.early_cancellations.remove(index);
            return Err(DesktopError::new(ErrorCode::Cancelled));
        }
        if registry.pending.contains_key(&id) {
            return Err(DesktopError::new(ErrorCode::InvalidInput));
        }
        if registry.pending.len() >= MAX_REGISTERED {
            return Err(DesktopError::rate_limited(None));
        }
        let (sender, cancel) = oneshot::channel();
        registry.pending.insert(
            id,
            Pending {
                version,
                cancel: Some(sender),
            },
        );
        Ok(RegisteredRequest {
            owner: self,
            id,
            cancel,
        })
    }

    pub fn cancel(&self, id: Uuid) -> Result<(), DesktopError> {
        let mut registry = self.lock()?;
        if let Some(request) = registry.pending.get_mut(&id) {
            if let Some(cancel) = request.cancel.take() {
                let _ = cancel.send(ErrorCode::Cancelled);
            }
        } else if !registry.early_cancellations.contains(&id) {
            if registry.early_cancellations.len() == MAX_EARLY_CANCELLATIONS {
                registry.early_cancellations.pop_front();
            }
            registry.early_cancellations.push_back(id);
        }
        Ok(())
    }

    pub fn invalidate_except(&self, version: &str) {
        if let Ok(mut registry) = self.lock() {
            for request in registry.pending.values_mut() {
                if request.version != version {
                    if let Some(cancel) = request.cancel.take() {
                        let _ = cancel.send(ErrorCode::SettingsChanged);
                    }
                }
            }
        }
    }

    fn lock(&self) -> Result<MutexGuard<'_, Registry>, DesktopError> {
        self.registry
            .lock()
            .map_err(|_| DesktopError::new(ErrorCode::HostUnavailable))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invalidation_targets_only_the_obsolete_settings_version() {
        let requests = Requests::new();
        let old_id = Uuid::new_v4();
        let mut old = requests
            .register(old_id, "old".into())
            .expect("register old");
        let mut current = requests
            .register(Uuid::new_v4(), "current".into())
            .expect("register current");
        requests.invalidate_except("current");
        assert!(matches!(
            old.cancel.try_recv(),
            Ok(ErrorCode::SettingsChanged)
        ));
        assert!(matches!(
            current.cancel.try_recv(),
            Err(oneshot::error::TryRecvError::Empty)
        ));
        drop(old);
        assert!(requests.register(old_id, "current".into()).is_ok());
    }

    #[test]
    fn cancellation_can_arrive_before_ipc_registration() {
        let requests = Requests::new();
        let id = Uuid::new_v4();
        requests.cancel(id).expect("record cancellation");
        assert!(requests.register(id, "current".into()).is_err());
        assert!(requests.register(Uuid::new_v4(), "current".into()).is_ok());
    }
}
