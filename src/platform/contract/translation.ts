export interface TranslationConfig {
  baseUrl: string;
  model: string;
  targetLanguage: string;
}

export interface TranslationSettings extends TranslationConfig {
  version: string;
  hasCredential: boolean;
  credentialCleanupPending: boolean;
}

export type TranslationSettingsInput = TranslationConfig & {
  credential: { action: 'keep' } | { action: 'replace'; secret: string } | { action: 'clear' };
};

export interface TranslationRequest {
  requestId: string;
  settingsVersion: string;
  text: string;
}

export interface TranslationGateway {
  getSettings(): Promise<TranslationSettings>;
  onSettingsChange?(listener: (settings: TranslationSettings) => void): Promise<() => void>;
  saveSettings(input: TranslationSettingsInput): Promise<TranslationSettings>;
  testSettings(input: TranslationSettingsInput): Promise<{ sample: string }>;
  translate(input: TranslationRequest): Promise<{ requestId: string; translation: string }>;
  cancel(requestId: string): Promise<void>;
}
