import { invoke } from '@tauri-apps/api/core';

import { toDesktopError, type DesktopError } from '../contract';

export async function invokeDesktop(
  command: string,
  args?: Record<string, unknown>,
): Promise<unknown> {
  try {
    return await invoke<unknown>(command, args);
  } catch (error) {
    throw toDesktopError(error);
  }
}

export function invalidResponse(): DesktopError {
  return { code: 'hostUnavailable', retryAfterMs: null };
}
