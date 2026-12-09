import { useEffect, useState } from 'react';

import {
  toDesktopError,
  type DesktopError,
  type TranslationGateway,
  type TranslationSettings,
} from '../../../platform/contract';

export function useTranslationSettings(gateway: TranslationGateway | null) {
  const [settings, setSettings] = useState<TranslationSettings | null>(null);
  const [error, setError] = useState<DesktopError | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!gateway) return;
    let active = true;
    void gateway.getSettings().then(
      (loaded) => {
        if (active) {
          setSettings(loaded);
          setError(null);
        }
      },
      (reason) => {
        if (active) setError(toDesktopError(reason));
      },
    );
    return () => {
      active = false;
    };
  }, [gateway, attempt]);

  return {
    settings,
    error,
    apply: setSettings,
    retry() {
      setError(null);
      setAttempt((previous) => previous + 1);
    },
  };
}
