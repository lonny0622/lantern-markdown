import { message, type UiMessage } from '../../i18n';
import {
  useEffectEvent,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
} from 'react';

import type { DocumentTab } from '../../features/documents';
import type { EditorSurfaceHandle } from '../../features/editor';
import type { DocumentFiles, FileSnapshot } from '../../platform/contract';

const HEADING_INSET_PX = 16;

interface DocumentLinkOptions {
  active: DocumentTab | null;
  files: Pick<DocumentFiles, 'openDocumentLink' | 'openWebLink'>;
  folderIds: readonly string[];
  blocked: boolean;
  viewport: RefObject<HTMLElement | null>;
  editor(): EditorSurfaceHandle | null;
  run(action: () => Promise<FileSnapshot>): Promise<FileSnapshot | undefined>;
  open(file: FileSnapshot): boolean;
  edit(anchor: HTMLAnchorElement): boolean;
  notify(message: UiMessage): void;
}

function headingSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

function linkElement(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]') : null;
}

export function useDocumentLinks({
  active,
  files,
  folderIds,
  blocked,
  viewport,
  editor,
  run,
  open,
  edit,
  notify,
}: DocumentLinkOptions) {
  const pending = useRef<{ fileId: string; fragment: string } | null>(null);

  function goToAnchor(fragment: string) {
    const surface = editor();
    const area = viewport.current;
    if (!surface || !area) return;
    const namedAnchor = surface.anchorTop(fragment);
    if (namedAnchor !== null) {
      area.scrollTop += namedAnchor - area.getBoundingClientRect().top - HEADING_INSET_PX;
      return;
    }
    const slugs = new Map<string, number>();
    for (const heading of surface.readHeadings() ?? []) {
      const slug = headingSlug(heading.title);
      const count = slugs.get(slug) ?? 0;
      slugs.set(slug, count + 1);
      if (fragment !== (count ? `${slug}-${count}` : slug) && fragment !== heading.title) continue;
      const top = surface.headingTop(heading.position);
      if (top !== null) {
        area.scrollTop += top - area.getBoundingClientRect().top - HEADING_INSET_PX;
        return;
      }
    }
    notify(message('documents.anchorMissing'));
  }

  const finishLink = useEffectEvent(() => {
    const link = pending.current;
    if (!link || active?.fileId !== link.fileId || !active.editorReady) return;
    pending.current = null;
    goToAnchor(link.fragment);
  });

  // 在工作区恢复目标标签原有滚动位置之后，再定位链接指定的标题。
  useLayoutEffect(() => {
    if (!active?.editorReady || pending.current?.fileId !== active.fileId) return;
    const frame = requestAnimationFrame(() => finishLink());
    return () => cancelAnimationFrame(frame);
  }, [active?.fileId, active?.editorReady]);

  async function follow(href: string) {
    if (blocked) return;
    pending.current = null;
    const raw = href.trim();
    if (!raw) return;
    try {
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
        const url = new URL(raw);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
          notify(message('documents.unsupportedLink'));
          return;
        }
        await files.openWebLink(url.href);
        return;
      }
      const hash = raw.indexOf('#');
      const fragment = hash < 0 ? '' : decodeURIComponent(raw.slice(hash + 1));
      const relative = decodeURIComponent(
        (hash < 0 ? raw : raw.slice(0, hash)).split('?')[0] ?? '',
      );
      if (!relative) {
        if (fragment) goToAnchor(fragment);
        return;
      }
      if (!active?.fileId || relative.startsWith('/') || relative.includes('\\')) {
        notify(message('documents.relativeLink'));
        return;
      }
      const origin = active.fileId;
      const file = await run(() => files.openDocumentLink(origin, relative, folderIds));
      if (!file) return;
      if (file.fileId === origin) {
        if (fragment) goToAnchor(fragment);
        return;
      }
      if (open(file) && fragment) pending.current = { fileId: file.fileId, fragment };
    } catch {
      notify(message('documents.linkFailed'));
    }
  }

  function onClickCapture(event: MouseEvent<HTMLElement>) {
    const link = linkElement(event.target);
    if (!link || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    void follow(link.getAttribute('href') ?? '');
  }

  function onKeyDownCapture(event: KeyboardEvent<HTMLElement>) {
    const link = linkElement(event.target);
    if (!link || event.key !== 'Enter' || event.target !== link || event.nativeEvent.isComposing)
      return;
    event.preventDefault();
    event.stopPropagation();
    void follow(link.getAttribute('href') ?? '');
  }

  function onContextMenuCapture(event: MouseEvent<HTMLElement>) {
    const link = linkElement(event.target);
    if (!blocked && link && edit(link)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  return { onClickCapture, onKeyDownCapture, onContextMenuCapture };
}
