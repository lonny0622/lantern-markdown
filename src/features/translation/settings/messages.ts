import type { DesktopError } from '../../../platform/contract';

export function describeTranslationError(error: DesktopError): string {
  switch (error.code) {
    case 'invalidInput':
      return '请检查接口地址、模型、目标语言和 API Key。';
    case 'credentialUnavailable':
      return '无法读取钥匙串凭据，或服务拒绝授权。请检查 API Key 和访问权限。';
    case 'credentialReentryRequired':
      return '钥匙串密钥与当前接口未绑定。请在翻译设置中重新填写并保存 API Key。';
    case 'providerRejected':
      return '服务未返回有效译文。请检查网络、接口和模型。';
    case 'timeout':
      return '翻译服务连接超时。';
    case 'rateLimited':
      return error.retryAfterMs
        ? `服务限流。请等待 ${Math.ceil(error.retryAfterMs / 1000)} 秒后重试。`
        : '服务暂时限流，请稍后重试。';
    case 'settingsChanged':
      return '翻译配置已更新，请重新启用双语。';
    case 'preferencesDamaged':
      return '偏好文件已损坏。';
    case 'recoveryIncompatible':
      return '当前应用版本无法读取此翻译配置。';
    default:
      return '翻译服务暂时不可用，请重试。';
  }
}
