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
  | { status: 'queued'; retrying?: boolean }
  | { status: 'running'; requestId: string; retrying?: boolean }
  | { status: 'ready'; translation: string }
  | { status: 'failed'; error: DesktopError; retryAt: number };

export interface TranslationSnapshot {
  scope: TranslationScope | null;
  translations: readonly (Paragraph & { status: 'ready'; translation: string })[];
  translatingParagraphs: readonly (Paragraph & { status: 'pending'; retrying: boolean })[];
  failedParagraphs: readonly (Paragraph & { error: DesktopError; canRetry: boolean })[];
  pending: number;
  stopped: boolean;
  tooLong: number;
}

const EMPTY: TranslationSnapshot = {
  scope: null,
  translations: [],
  translatingParagraphs: [],
  failedParagraphs: [],
  pending: 0,
  stopped: false,
  tooLong: 0,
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
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let debouncing = false;
  let translating = 0;
  let paused = false;
  let stopped = false;
  let tooLong = 0;

  function publish() {
    if (paused) return;
    if (!active) {
      if (snapshot === EMPTY) return;
      clearTimeout(retryTimer);
      snapshot = EMPTY;
      subscribers.forEach((notify) => notify());
      return;
    }
    const translations: (Paragraph & { status: 'ready'; translation: string })[] = [];
    const translatingParagraphs: (Paragraph & { status: 'pending'; retrying: boolean })[] = [];
    const failedParagraphs: (Paragraph & { error: DesktopError; canRetry: boolean })[] = [];
    const now = Date.now();
    let nextRetryAt = Infinity;
    const next: TranslationSnapshot = {
      scope: active,
      translations,
      translatingParagraphs,
      failedParagraphs,
      pending: 0,
      stopped,
      tooLong,
    };
    for (const paragraph of paragraphs) {
      const job = jobs.get(paragraph.text);
      if (job?.status === 'ready')
        translations.push({ ...paragraph, status: 'ready', translation: job.translation });
      // 重复原文共用一个请求。限制在途占位数量，避免长文档一次插入大量装饰。
      if (job?.status === 'running' && translatingParagraphs.length < MAX_PARALLEL) {
        translatingParagraphs.push({ ...paragraph, status: 'pending', retrying: !!job.retrying });
      }
      if (job?.status === 'queued' || job?.status === 'running') next.pending += 1;
      if (job?.status === 'failed') {
        const canRetry = job.retryAt <= now;
        if (!canRetry) nextRetryAt = Math.min(job.retryAt, nextRetryAt);
        failedParagraphs.push({ ...paragraph, error: job.error, canRetry });
      }
    }
    clearTimeout(retryTimer);
    if (Number.isFinite(nextRetryAt)) retryTimer = setTimeout(publish, nextRetryAt - now);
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
    if (paused || stopped || debouncing || !active || !gateway) return;
    const scope = active;
    for (const [text, job] of jobs) {
      if (translating >= MAX_PARALLEL) break;
      if (job.status === 'queued') void translate(scope, text, gateway, job.retrying);
    }
  }

  async function translate(
    scope: TranslationScope,
    text: string,
    host: TranslationGateway,
    retrying?: boolean,
  ) {
    const requestId = crypto.randomUUID();
    const running: Job = { status: 'running', requestId, retrying };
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
      pump();
      publish();
    }
  }

  function synchronize(
    scope: TranslationScope | null,
    source: readonly Paragraph[],
    options?: { stopped: boolean },
  ) {
    if (!scope && !active) return;
    clearTimeout(timer);
    debouncing = false;
    if (!sameScope(active, scope)) jobs.forEach((_job, text) => remove(text));
    active = scope;
    stopped = options?.stopped ?? false;
    if (scope && knownSettings !== scope.settingsVersion) {
      knownSettings = scope.settingsVersion;
      cache.clear();
    }

    paragraphs = scope ? source.filter((item) => !exceedsParagraphLimit(item.text)) : [];
    tooLong = scope ? source.length - paragraphs.length : 0;
    const texts = new Set(paragraphs.map((item) => item.text));
    jobs.forEach((job, text) => {
      if (!texts.has(text)) remove(text);
      else if (stopped && job.status === 'running') {
        remove(text);
        jobs.set(text, { status: 'queued', retrying: job.retrying });
      }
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
    if (!stopped && [...jobs.values()].some((job) => job.status === 'queued')) {
      debouncing = true;
      timer = setTimeout(() => {
        debouncing = false;
        pump();
        publish();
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
      pump();
      publish();
    },
    retryFailed(scope: TranslationScope, onlyText?: string) {
      if (!sameScope(active, scope) || paused) return;
      const now = Date.now();
      jobs.forEach((job, text) => {
        if (
          job.status === 'failed' &&
          job.retryAt <= now &&
          (onlyText === undefined || onlyText === text)
        ) {
          jobs.set(text, { status: 'queued', retrying: true });
        }
      });
      pump();
      publish();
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
