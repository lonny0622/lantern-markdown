import { message, type UiMessage } from '../../../i18n';
import type { DesktopErrorCode } from '../../../platform/contract';

export function documentErrorMessage(code: DesktopErrorCode): UiMessage {
  switch (code) {
    case 'fileConflict':
      return message('documents.conflict');
    case 'recoveryIncompatible':
      return message('documents.incompatible');
    case 'unsupportedEncoding':
      return message('documents.unsupportedEncoding');
    case 'invalidInput':
      return message('documents.invalidInput');
    case 'notFound':
      return message('documents.notFound');
    case 'notAuthorized':
      return message('documents.notAuthorized');
    case 'fileInUse':
      return message('documents.fileInUse');
    case 'targetAlreadyOpen':
      return message('documents.targetAlreadyOpen');
    case 'writeUncertain':
      return message('documents.writeUncertain');
    case 'staleCheckpoint':
      return message('documents.staleCheckpoint');
    default:
      return message('documents.operationFailed');
  }
}
