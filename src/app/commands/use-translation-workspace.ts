import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import type { EditorSurfaceHandle } from '../../features/editor';
import {
  createTranslationQueue,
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
}

export function useTranslationWorkspace({
  document,
  tabs,
  gateway,
  composing,
  getEditor,
}: Options) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [consent, setConsent] = useState<TranslationScope | null>(null);
  const [enabledByTab, setEnabledByTab] = useState<ReadonlyMap<string, string>>(() => new Map());
  const settingsState = useTranslationSettings(gateway);
  const { settings } = settingsState;
  const queue = useMemo(() => createTranslationQueue(gateway), [gateway]);
  const snapshot = useSyncExternalStore(queue.subscribe, queue.getSnapshot);
  const enabled = !!settings && !!document && enabledByTab.get(document.tabId) === settings.version;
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
    queue.synchronize(scope, paragraphs);
    queue.resumePresentation();
  });

  useLayoutEffect(() => {
    if (!composing) synchronize();
  }, [composing, document?.revision, scopeKey, queue]);

  const present = useEffectEvent(() => {
    getEditor()?.setParagraphTranslations(current?.translations ?? []);
  });

  useLayoutEffect(() => {
    if (!composing) present();
  }, [composing, scopeKey, current]);

  useEffect(() => () => queue.reset(), [queue]);

  useEffect(() => {
    queue.retainTabs(new Set(tabs.map((tab) => tab.tabId)));
  }, [queue, tabs]);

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
      setSettingsOpen(true);
      return;
    }
    setConsent({
      tabId: document.tabId,
      editorVersion: document.editorVersion,
      settingsVersion: settings.version,
    });
  }

  function confirm() {
    if (
      !consent ||
      consent.settingsVersion !== settings?.version ||
      consent.tabId !== document?.tabId ||
      consent.editorVersion !== document.editorVersion
    )
      return;
    const openTabs = new Set(tabs.map((tab) => tab.tabId));
    setEnabledByTab((previous) => {
      const next = new Map(
        [...previous].filter(([id, version]) => openTabs.has(id) && version === settings.version),
      );
      next.set(consent.tabId, settings.version);
      return next;
    });
  }

  return {
    ...settingsState,
    enabled,
    current,
    settingsOpen,
    consent,
    toggle,
    confirm,
    openSettings: () => setSettingsOpen(true),
    closeSettings: () => setSettingsOpen(false),
    closeConsent: () => setConsent(null),
    deferPresentation: queue.deferPresentation,
    retryFailed: queue.retryFailed,
  };
}
