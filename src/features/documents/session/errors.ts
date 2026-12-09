import type { DesktopErrorCode } from '../../../platform/contract';

export function describeDocumentError(code: DesktopErrorCode): string {
  switch (code) {
    case 'fileConflict':
      return '文件已被其他应用修改。可以核对磁盘版本，或将当前内容另存为新文件。';
    case 'recoveryIncompatible':
      return '工作区记录不兼容，原恢复文件已保留。';
    case 'unsupportedEncoding':
      return '此文件是非 UTF-8 文本，无法打开。';
    case 'invalidInput':
      return '文件类型不受支持，或文件超过 8 MiB。';
    case 'notFound':
      return '文件已移动或删除。';
    case 'notAuthorized':
      return '文件授权已失效或文件为只读。';
    case 'fileInUse':
      return '无法安全替换此文件。请尝试另存为。';
    case 'targetAlreadyOpen':
      return '另存目标已在标签中打开。请选择新的文件名。';
    case 'writeUncertain':
      return '文件可能已写入。请先核对磁盘版本。';
    case 'staleCheckpoint':
      return '工作区状态已更新。当前检查点已过期。';
    default:
      return '暂时无法完成文件操作。';
  }
}
