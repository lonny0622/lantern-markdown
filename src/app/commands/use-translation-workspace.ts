import { useTranslation } from 'react-i18next';
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import { renderMessage } from '../../i18n';
import type { EditorSurfaceHandle } from '../../features/editor';
import {
  createTranslationQueue,
  translationErrorMessage,
  useTranslationSettings,
  type TranslationScope,
} from '../../features/translation';
import type { DocumentMode, TranslationGateway } from '../../platform/contract';

interface TranslationDocument {
  tabId: string;
  editorVersion: number;
  editorReady: boolean;
  mode: DocumentMode | null;
  revision: number;
}

interface Options {
  document: TranslationDocument | null | undefined;
  tabs: readonly { tabId: string }[];
  gateway: TranslationGateway | null;
  composing: boolean;
  getEditor(): EditorSurfaceHandle | null;
  openSettings(): void;
}

interface EnabledTranslation {
  version: string;
  stopped: boolean;
}

interface TranslationConsent extends TranslationScope {
  wordCount: number;
}

export function useTranslationWorkspace({
  document,
  tabs,
  gateway,
  composing,
  getEditor,
  openSettings,
}: Options) {
  const { t, i18n } = useTranslation();
  const [consent, setConsent] = useState<TranslationConsent | null>(null);
  const [approvedVersion, setApprovedVersion] = useState<string | null>(null);
  const [enabledByTab, setEnabledByTab] = useState<ReadonlyMap<string, EnabledTranslation>>(
    () => new Map(),
  );
  const settingsState = useTranslationSettings(gateway);
  const { settings } = settingsState;
  if (
    consent &&
    (consent.settingsVersion !== settings?.version ||
      consent.tabId !== document?.tabId ||
      consent.editorVersion !== document.editorVersion)
  ) {
    setConsent(null);
  }
  const queue = useMemo(() => createTranslationQueue(gateway), [gateway]);
  const snapshot = useSyncExternalStore(queue.subscribe, queue.getSnapshot);
  const tabSettings = document ? enabledByTab.get(document.tabId) : undefined;
  const enabled = !!settings && tabSettings?.version === settings.version;
  const stopped = enabled && tabSettings.stopped;
  const scope =
    enabled && document?.editorReady && document.mode === 'visual'
      ? {
          tabId: document.tabId,
          editorVersion: document.editorVersion,
          settingsVersion: settings.version,
        }
      : null;
  const scopeKey = scope && JSON.stringify(scope);
  const current =
    scope &&
    snapshot.scope?.tabId === scope.tabId &&
    snapshot.scope?.editorVersion === scope.editorVersion &&
    snapshot.scope?.settingsVersion === scope.settingsVersion
      ? snapshot
      : null;

  const synchronize = useEffectEvent(() => {
    const paragraphs = scope ? (getEditor()?.readTranslationParagraphs() ?? []) : [];
    queue.synchronize(scope, paragraphs, { stopped });
    queue.resumePresentation();
  });

  useLayoutEffect(() => {
    if (!composing) synchronize();
  }, [composing, document?.revision, scopeKey, stopped, queue]);

  const present = useEffectEvent(() => {
    getEditor()?.setParagraphTranslations(
      current
        ? [
            ...current.translations,
            ...current.translatingParagraphs,
            ...current.failedParagraphs.map((paragraph) => ({
              ...paragraph,
              status: 'failed' as const,
              message:
                paragraph.canRetry && paragraph.error.code === 'rateLimited'
                  ? t('translation.rateLimitLifted')
                  : renderMessage(t, translationErrorMessage(paragraph.error)),
              retry:
                paragraph.canRetry && !current.stopped && scope
                  ? () => {
                      getEditor()?.focus();
                      queue.retryFailed(scope, paragraph.text);
                    }
                  : undefined,
            })),
          ]
        : [],
    );
  });

  useLayoutEffect(() => {
    if (!composing) present();
  }, [composing, scopeKey, current, i18n.resolvedLanguage]);

  useEffect(() => () => queue.reset(), [queue]);

  useEffect(() => {
    queue.retainTabs(new Set(tabs.map((tab) => tab.tabId)));
  }, [queue, tabs]);

  function enable(tabId: string, version: string) {
    const openTabs = new Set(tabs.map((tab) => tab.tabId));
    setEnabledByTab((previous) => {
      const next = new Map(
        [...previous].filter(([id, state]) => openTabs.has(id) && state.version === version),
      );
      next.set(tabId, { version, stopped: false });
      return next;
    });
  }

  function toggle() {
    if (!document) return;
    if (enabled) {
      setEnabledByTab((previous) => {
        const next = new Map(previous);
        next.delete(document.tabId);
        return next;
      });
      return;
    }
    if (!settings?.baseUrl || !settings.model) {
      openSettings();
      return;
    }
    if (approvedVersion === settings.version) {
      enable(document.tabId, settings.version);
      return;
    }
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
    let wordCount = 0;
    for (const { text } of getEditor()?.readTranslationParagraphs() ?? []) {
      for (const segment of segmenter.segment(text)) {
        if (segment.isWordLike) wordCount += 1;
      }
    }
    setConsent({
      tabId: document.tabId,
      editorVersion: document.editorVersion,
      settingsVersion: settings.version,
      wordCount,
    });
  }

  function confirm(rememberForSession: boolean) {
    if (
      !consent ||
      consent.settingsVersion !== settings?.version ||
      consent.tabId !== document?.tabId ||
      consent.editorVersion !== document.editorVersion
    )
      return;
    if (rememberForSession) setApprovedVersion(settings.version);
    enable(consent.tabId, settings.version);
  }

  function setStopped(stopped: boolean) {
    if (!scope || composing) return;
    setEnabledByTab((previous) => {
      if (previous.get(scope.tabId)?.version !== scope.settingsVersion) return previous;
      const next = new Map(previous);
      next.set(scope.tabId, { version: scope.settingsVersion, stopped });
      return next;
    });
  }

  return {
    settings,
    enabled,
    current,
    consent,
    toggle,
    confirm,
    closeConsent: () => setConsent(null),
    deferPresentation: queue.deferPresentation,
    stop: () => setStopped(true),
    resume: () => setStopped(false),
    retryFailed: () => {
      if (scope && !stopped) queue.retryFailed(scope);
    },
  };
}
