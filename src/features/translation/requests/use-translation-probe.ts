import { useCallback, useEffect, useRef, useState } from 'react';

const RESPONSE_DELAY_MS = 1_500;

interface Probe {
  fileId: string;
  revision: number;
  status: 'waiting' | 'visible';
}

export function useTranslationProbe(fileId: string | undefined, revision: number) {
  const [probe, setProbe] = useState<Probe | null>(null);
  const timer = useRef(0);
  const composing = useRef(false);
  const queued = useRef<Probe | null>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const setComposing = useCallback((active: boolean) => {
    composing.current = active;
    if (active || !queued.current) return;
    setProbe(queued.current);
    queued.current = null;
  }, []);

  function start() {
    if (!fileId || composing.current) return;
    window.clearTimeout(timer.current);
    queued.current = null;
    const request = { fileId, revision };
    setProbe({ ...request, status: 'waiting' });
    timer.current = window.setTimeout(() => {
      const result: Probe = { ...request, status: 'visible' };
      // 返回时只暂存结果，避免选词过程中为译文触发 React 渲染。
      if (composing.current) queued.current = result;
      else setProbe(result);
    }, RESPONSE_DELAY_MS);
  }

  const current = probe?.fileId === fileId && probe?.revision === revision ? probe : null;
  return {
    start,
    setComposing,
    pending: current?.status === 'waiting',
    visible: current?.status === 'visible',
  };
}
