import { highlightRegions, type CodeRegion, type CodeTokens } from './tokens';

const HIGHLIGHT_DELAY_MS = 100;

export function scheduleHighlight(
  read: () => CodeRegion[],
  composing: () => boolean,
  apply: (tokens: CodeTokens[]) => void,
) {
  let timer: ReturnType<typeof setTimeout>;
  let revision = 0;
  function schedule() {
    clearTimeout(timer);
    const requested = ++revision;
    timer = setTimeout(async () => {
      if (composing()) {
        schedule();
        return;
      }
      const tokens = await highlightRegions(read());
      if (requested !== revision) return;
      if (composing()) schedule();
      else apply(tokens);
    }, HIGHLIGHT_DELAY_MS);
  }

  return {
    schedule,
    destroy() {
      clearTimeout(timer);
      revision += 1;
    },
  };
}
