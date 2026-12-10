import { message, type UiMessage } from '../../../i18n';
import type { DesktopError } from '../../../platform/contract';

export function translationErrorMessage(error: DesktopError): UiMessage {
  switch (error.code) {
    case 'invalidInput':
      return message('translation.invalidInput');
    case 'credentialUnavailable':
      return message('translation.credentialUnavailable');
    case 'credentialReentryRequired':
      return message('translation.credentialReentry');
    case 'providerRejected':
      return message('translation.providerRejected');
    case 'timeout':
      return message('translation.timeout');
    case 'rateLimited':
      return error.retryAfterMs
        ? message('translation.rateLimitedSeconds', {
            seconds: Math.ceil(error.retryAfterMs / 1000),
          })
        : message('translation.rateLimited');
    case 'settingsChanged':
      return message('translation.settingsChanged');
    case 'preferencesDamaged':
      return message('translation.preferencesDamaged');
    case 'recoveryIncompatible':
      return message('translation.incompatible');
    default:
      return message('translation.unavailable');
  }
}
