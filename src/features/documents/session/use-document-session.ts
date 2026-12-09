import { useCallback, useEffect, useRef, useState } from 'react';

import {
  toDesktopError,
  type DesktopErrorCode,
  type DocumentFiles,
  type FileSnapshot,
} from '../../../platform/contract';

interface OpenDocument extends FileSnapshot {
  savedRevision: number;
  savedMarkdown: string | null;
}

export function describeDocumentError(code: DesktopErrorCode): string {
  switch (code) {
    case 'fileConflict':
      return '文件已被其他应用修改。请保留当前编辑并检查磁盘版本。';
    case 'recoveryIncompatible':
      return '本地草稿版本不兼容。';
    case 'unsupportedEncoding':
      return '此文件不是 UTF-8 文本，无法在样机中打开。';
    case 'invalidInput':
      return '文件类型不受支持，或超过样机的 8 MiB 上限。';
    case 'notFound':
      return '文件已移动或删除。';
    case 'notAuthorized':
      return '文件授权已失效或文件为只读。';
    default:
      return '暂时无法完成文件操作。';
  }
}

export function useDocumentSession(files: DocumentFiles) {
  const [document, setDocument] = useState<OpenDocument | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(true);
  const [recovered, setRecovered] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const activeOperation = useRef(true);
  const markEdited = useCallback(() => setRevision((current) => current + 1), []);

  useEffect(() => {
    let current = true;
    void files
      .recoverDraft()
      .then(
        (snapshot) => {
          if (!current || !snapshot) return;
          setDocument({ ...snapshot, savedRevision: 0, savedMarkdown: null });
          setRevision(1);
          setRecovered(true);
          if (snapshot.recoveryUnverified) {
            setNotice('旧版草稿可复制查看，无法直接写回原文件。');
          } else if (snapshot.recoveryConflict) {
            setNotice('原文件已移动或改动。可以复制恢复的草稿内容，原文件不会被覆盖。');
          }
        },
        (error: unknown) => {
          if (!current) return;
          const code = toDesktopError(error).code;
          setNotice(
            code === 'fileConflict'
              ? '草稿对应的磁盘文件已改动，本地草稿仍保留。'
              : describeDocumentError(code),
          );
        },
      )
      .finally(() => {
        if (!current) return;
        activeOperation.current = false;
        setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [files]);

  async function open({ discardCurrentDraft = false } = {}): Promise<boolean> {
    if (activeOperation.current) return false;
    activeOperation.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const snapshot = await files.pickDocument(
        document && discardCurrentDraft
          ? { fileId: document.fileId, expectedVersion: document.version }
          : undefined,
      );
      if (!snapshot) return false;
      setRevision(0);
      setRecovered(false);
      setDocument({ ...snapshot, savedRevision: 0, savedMarkdown: snapshot.markdown });
      return true;
    } catch (error) {
      setNotice(describeDocumentError(toDesktopError(error).code));
      return false;
    } finally {
      activeOperation.current = false;
      setBusy(false);
    }
  }

  async function save(markdown: string) {
    if (!document || activeOperation.current) return false;
    activeOperation.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const receipt = await files.saveFile({
        fileId: document.fileId,
        expectedVersion: document.version,
        markdown,
        editRevision: revision,
      });
      setDocument({
        ...document,
        version: receipt.version,
        savedRevision: receipt.editRevision,
        savedMarkdown: markdown,
      });
      setRecovered(false);
      return true;
    } catch (error) {
      setNotice(describeDocumentError(toDesktopError(error).code));
      return false;
    } finally {
      activeOperation.current = false;
      setBusy(false);
    }
  }

  const fileId = document?.fileId;
  const version = document?.version;
  const checkpoint = useCallback(
    async (markdown: string) => {
      if (!fileId || !version || activeOperation.current) return;
      await files.checkpointDraft({
        fileId,
        expectedVersion: version,
        markdown,
        editRevision: revision,
      });
    },
    [fileId, files, revision, version],
  );

  return {
    document,
    checkpoint,
    recovered,
    revision,
    busy,
    notice,
    setNotice,
    markEdited,
    dirty: document !== null && revision !== document.savedRevision,
    open,
    save,
  };
}
