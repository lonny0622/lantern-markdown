import {
  toDesktopError,
  type DesktopError,
  type TranslationGateway,
} from '../../../platform/contract';

const MAX_PARALLEL = 3;
const MAX_PARAGRAPH_CHARS = 12_000;
const MAX_CACHED_RESULTS = 256;
const REQUEST_DELAY_MS = 220;

export interface TranslationScope {
  tabId: string;
  editorVersion: number;
  settingsVersion: string;
}

interface Paragraph {
  position: number;
  text: string;
}

type Job =
  | { status: 'queued' }
  | { status: 'running'; requestId: string }
  | { status: 'ready'; translation: string }
  | { status: 'failed'; error: DesktopError; retryAt: number };

export interface TranslationSnapshot {
  scope: TranslationScope | null;
  translations: readonly (Paragraph & { translation: string })[];
  pending: number;
  failed: number;
  tooLong: number;
  error: DesktopError | null;
}

const EMPTY: TranslationSnapshot = {
  scope: null,
  translations: [],
  pending: 0,
  failed: 0,
  tooLong: 0,
  error: null,
};

function sameScope(left: TranslationScope | null, right: TranslationScope | null) {
  return (
    left?.tabId === right?.tabId &&
    left?.editorVersion === right?.editorVersion &&
    left?.settingsVersion === right?.settingsVersion
  );
}

function exceedsParagraphLimit(text: string) {
  if (text.length <= MAX_PARAGRAPH_CHARS) return false;
  let size = 0;
  const characters = text[Symbol.iterator]();
  while (!characters.next().done) {
    if (++size > MAX_PARAGRAPH_CHARS) return true;
  }
  return false;
}

export function createTranslationQueue(gateway: TranslationGateway | null) {
  const subscribers = new Set<() => void>();
  const jobs = new Map<string, Job>();
  const cache = new Map<string, { tabId: string; translation: string }>();
  let knownSettings: string | undefined;
  let active: TranslationScope | null = null;
  let paragraphs: readonly Paragraph[] = [];
  let snapshot = EMPTY;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let debouncing = false;
  let translating = 0;
  let paused = false;
  let tooLong = 0;

  function publish() {
    if (paused) return;
    const next: TranslationSnapshot = {
      scope: active,
      translations: [],
      pending: 0,
      failed: 0,
      tooLong,
      error: null,
    };
    const translations: (Paragraph & { translation: string })[] = [];
    for (const paragraph of paragraphs) {
      const job = jobs.get(paragraph.text);
      if (job?.status === 'ready')
        translations.push({ ...paragraph, translation: job.translation });
      if (job?.status === 'queued' || job?.status === 'running') next.pending += 1;
      if (job?.status === 'failed') {
        next.failed += 1;
        next.error ??= job.error;
      }
    }
    next.translations = translations;
    snapshot = next;
    subscribers.forEach((notify) => notify());
  }

  function remove(text: string) {
    const job = jobs.get(text);
    jobs.delete(text);
    if (job?.status === 'running') void gateway?.cancel(job.requestId).catch(() => undefined);
  }

  function cacheKey(scope: TranslationScope, text: string) {
    return JSON.stringify([scope.tabId, scope.settingsVersion, text]);
  }

  function remember(scope: TranslationScope, text: string, translation: string) {
    cache.set(cacheKey(scope, text), { tabId: scope.tabId, translation });
    if (cache.size > MAX_CACHED_RESULTS) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
  }

  function pump() {
    if (paused || debouncing || !active || !gateway) return;
    const scope = active;
    for (const [text, job] of jobs) {
      if (translating >= MAX_PARALLEL) break;
      if (job.status === 'queued') void translate(scope, text, gateway);
    }
  }

  async function translate(scope: TranslationScope, text: string, host: TranslationGateway) {
    const requestId = crypto.randomUUID();
    const running: Job = { status: 'running', requestId };
    jobs.set(text, running);
    translating += 1;
    try {
      const { translation } = await host.translate({
        requestId,
        text,
        settingsVersion: scope.settingsVersion,
      });
      if (jobs.get(text) !== running) return;
      jobs.set(text, { status: 'ready', translation });
      remember(scope, text, translation);
    } catch (reason) {
      if (jobs.get(text) !== running) return;
      const error = toDesktopError(reason);
      jobs.set(text, { status: 'failed', error, retryAt: Date.now() + (error.retryAfterMs ?? 0) });
    } finally {
      translating -= 1;
      publish();
      pump();
    }
  }

  function synchronize(scope: TranslationScope | null, source: readonly Paragraph[]) {
    clearTimeout(timer);
    debouncing = false;
    if (!sameScope(active, scope)) jobs.forEach((_job, text) => remove(text));
    active = scope;
    if (scope && knownSettings !== scope.settingsVersion) {
      knownSettings = scope.settingsVersion;
      cache.clear();
    }

    paragraphs = scope ? source.filter((item) => !exceedsParagraphLimit(item.text)) : [];
    tooLong = scope ? source.length - paragraphs.length : 0;
    const texts = new Set(paragraphs.map((item) => item.text));
    jobs.forEach((_job, text) => {
      if (!texts.has(text)) remove(text);
    });
    if (scope) {
      for (const text of texts) {
        if (jobs.has(text)) continue;
        const saved = cache.get(cacheKey(scope, text));
        jobs.set(
          text,
          saved ? { status: 'ready', translation: saved.translation } : { status: 'queued' },
        );
      }
    }
    if ([...jobs.values()].some((job) => job.status === 'queued')) {
      debouncing = true;
      timer = setTimeout(() => {
        debouncing = false;
        pump();
      }, REQUEST_DELAY_MS);
    }
    publish();
  }

  return {
    subscribe(listener: () => void) {
      subscribers.add(listener);
      return () => {
        subscribers.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    synchronize,
    deferPresentation() {
      paused = true;
    },
    resumePresentation() {
      if (!paused) return;
      paused = false;
      publish();
      pump();
    },
    retryFailed() {
      jobs.forEach((job, text) => {
        if (job.status === 'failed' && job.retryAt <= Date.now())
          jobs.set(text, { status: 'queued' });
      });
      publish();
      pump();
    },
    retainTabs(tabIds: ReadonlySet<string>) {
      cache.forEach(({ tabId }, key) => {
        if (!tabIds.has(tabId)) cache.delete(key);
      });
    },
    reset() {
      cache.clear();
      paused = false;
      synchronize(null, []);
    },
  };
}
