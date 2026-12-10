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
    let receivedUpdate = false;
    let stop: (() => void) | undefined;

    function apply(loaded: TranslationSettings) {
      if (!active) return;
      setSettings(loaded);
      setError(null);
    }

    async function watchSettings() {
      try {
        stop = await gateway?.onSettingsChange?.((loaded) => {
          receivedUpdate = true;
          apply(loaded);
        });
      } catch (reason) {
        console.error(reason);
      }
      if (!active) {
        stop?.();
        return;
      }
      try {
        const loaded = await gateway?.getSettings();
        if (loaded && !receivedUpdate) apply(loaded);
      } catch (reason) {
        if (active && !receivedUpdate) setError(toDesktopError(reason));
      }
    }

    void watchSettings();
    return () => {
      active = false;
      stop?.();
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
