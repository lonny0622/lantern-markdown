import { Button } from '../../../ui/primitives';
import { describeTranslationError } from '../settings/messages';
import type { TranslationSnapshot } from './queue';

export function TranslationStatus({
  status,
  composing,
  retry,
}: {
  status: TranslationSnapshot;
  composing: boolean;
  retry(): void;
}) {
  const counts = [];
  if (status.pending) counts.push(`翻译中 ${status.pending} 段`);
  if (status.translations.length) counts.push(`已翻译 ${status.translations.length} 段`);
  if (status.tooLong) counts.push(`${status.tooLong} 段超出长度限制`);
  if (status.failed) counts.push(`${status.failed} 段失败`);
  return (
    <div className="translation-status">
      <output aria-live="polite">
        {counts.join(' · ') || '当前没有可翻译段落'}
        {status.error && `。 ${describeTranslationError(status.error)}`}
      </output>
      {status.failed > 0 && (
        <Button disabled={composing} onClick={retry}>
          重试失败段落
        </Button>
      )}
    </div>
  );
}
