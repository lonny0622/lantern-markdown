import { i18n, i18nReady } from '../../i18n';
import type { Locale, LocalePreferences } from '../../platform/contract';

const LOCALE_READ_TIMEOUT_MS = 1_500;

export type Localization = Awaited<ReturnType<typeof connectLocalization>>;

export async function connectLocalization(preferences: LocalePreferences) {
  await i18nReady;
  let composing = false;
  let pending: Locale | undefined;
  let stopListening: (() => void) | undefined;
  let receivedChange = false;
  let disposed = false;
  let readFailed = false;

  async function apply(locale: Locale) {
    if (disposed) return;
    if (composing) {
      pending = locale;
      return;
    }
    if (i18n.resolvedLanguage !== locale) await i18n.changeLanguage(locale);
    if (disposed) return;
    document.documentElement.lang = i18n.resolvedLanguage ?? locale;
    document.title = i18n.t('common.appName');
    const startup = document.querySelector('#root > .startup-message[role="status"]');
    if (startup) startup.textContent = i18n.t('workspace.starting');
  }

  const readPreference = async () => {
    if (preferences.onLocaleChange) {
      try {
        stopListening = await preferences.onLocaleChange((locale) => {
          receivedChange = true;
          void apply(locale);
        });
      } catch (error) {
        console.error(error);
      }
      if (disposed) {
        stopListening?.();
        return;
      }
    }
    const locale = await preferences.getLocale();
    if (!receivedChange) await apply(locale);
  };

  let timer = 0;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = window.setTimeout(
        () => reject(new Error('locale read timeout')),
        LOCALE_READ_TIMEOUT_MS,
      );
    });
    await Promise.race([readPreference(), timeout]);
  } catch {
    readFailed = true;
  } finally {
    window.clearTimeout(timer);
  }

  return {
    initialReadFailed: readFailed,
    async select(locale: Locale) {
      await preferences.setLocale(locale);
      receivedChange = true;
      await apply(locale);
    },
    setComposing(active: boolean) {
      composing = active;
      if (!active && pending) {
        const locale = pending;
        pending = undefined;
        void apply(locale);
      }
    },
    dispose() {
      disposed = true;
      stopListening?.();
    },
  };
}
