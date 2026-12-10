const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

const ERROR_CODES = [
  'storageUnavailable',
  'preferencesDamaged',
  'recoveryIncompatible',
  'hostUnavailable',
  'timeout',
  'invalidInput',
  'notFound',
  'notAuthorized',
  'unsupportedEncoding',
  'fileConflict',
  'fileInUse',
  'targetAlreadyOpen',
  'writeUncertain',
  'staleCheckpoint',
  'settingsChanged',
  'credentialUnavailable',
  'credentialReentryRequired',
  'providerRejected',
  'rateLimited',
  'cancelled',
] as const;
export type DesktopErrorCode = (typeof ERROR_CODES)[number];

export function isDesktopErrorCode(value: unknown): value is DesktopErrorCode {
  return ERROR_CODES.some((code) => code === value);
}

export interface DesktopError {
  code: DesktopErrorCode;
  retryAfterMs: number | null;
}

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme === value);
}

export function toDesktopError(value: unknown): DesktopError {
  if (typeof value === 'object' && value !== null && 'code' in value) {
    const code = ERROR_CODES.find((candidate) => candidate === value.code);
    if (code) {
      const delay = 'retryAfterMs' in value ? value.retryAfterMs : null;
      return {
        code,
        retryAfterMs:
          typeof delay === 'number' && Number.isFinite(delay) && delay >= 0 ? delay : null,
      };
    }
  }
  return { code: 'hostUnavailable', retryAfterMs: null };
}

export interface AppearancePreferences {
  getTheme(): Promise<Theme>;
  setTheme(theme: Theme): Promise<void>;
  onThemeChange?(listener: (theme: Theme) => void): Promise<() => void>;
}

const LOCALES = ['zh-CN', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'zh-CN';

export function isLocale(value: unknown): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

export interface LocalePreferences {
  getLocale(): Promise<Locale>;
  setLocale(locale: Locale): Promise<void>;
  onLocaleChange?(listener: (locale: Locale) => void): Promise<() => void>;
}

const SETTINGS_PAGES = ['appearance', 'translation', 'about'] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

export function isSettingsPage(value: unknown): value is SettingsPage {
  return SETTINGS_PAGES.some((page) => value === page);
}

export interface DesktopSettingsWindow {
  isSettingsWindow: boolean;
  open(page: SettingsPage): Promise<void>;
  readPage(): Promise<SettingsPage>;
  onPageChange(listener: (page: SettingsPage) => void): Promise<() => void>;
  show(): Promise<void>;
  close(): Promise<void>;
}

export interface DesktopHost {
  copyText(text: string): Promise<void>;
  onMenuCommand(listener: (command: WorkspaceCommand) => void): Promise<() => void>;
  appearance: AppearancePreferences;
  locale: LocalePreferences;
  documents: DocumentFiles;
  translation: TranslationGateway | null;
  settingsWindow?: DesktopSettingsWindow;
  titleBarOverlay?: boolean;
  showWorkspace(): Promise<void>;
}

export interface FileSnapshot {
  fileId: string;
  displayPath: string;
  markdown: string;
  version: string;
}

export interface SaveFileInput {
  fileId: string;
  expectedVersion: string;
  markdown: string;
  editRevision: number;
}

export interface SaveFileResult {
  version: string;
  editRevision: number;
}

export type DocumentMode = 'visual' | 'source';

export interface SourcePosition {
  offset: number;
  scrollTop: number;
}

export interface SidebarState {
  fileTree: boolean;
  outline: boolean;
}

export interface OpenBatch {
  files: FileSnapshot[];
  failures: { displayPath: string; error: DesktopError }[];
}

export interface FolderRoot {
  folderId: string;
  name: string;
  displayPath: string;
}

export interface FolderEntry {
  name: string;
  displayPath: string;
  path: string[];
  directory: boolean;
}

export interface FolderSearchHit {
  folderId: string;
  entry: FolderEntry;
}

export interface FolderSearchResult {
  hits: FolderSearchHit[];
  truncated: boolean;
  skipped: number;
}

export interface RecentFile {
  id: string;
  name: string;
  displayPath: string;
}

export interface FolderTree {
  folderId: string;
  expanded: boolean;
  expandedDirectories: string[][];
}

export interface RestoredFolder {
  root: FolderRoot;
  expanded: boolean;
  expandedDirectories: string[][];
  issue: DesktopErrorCode | null;
}

export interface OpenedFolders {
  folders: FolderRoot[];
  failures: OpenBatch['failures'];
}

export interface VisualRecovery {
  editorSchemaVersion: number;
  documentJson: string;
  anchor: number;
  head: number;
}

export interface WorkspaceDraftContent {
  markdown: string;
  visualRecovery?: VisualRecovery;
}

export interface WorkspaceDraft extends WorkspaceDraftContent {
  editRevision: number;
  baseVersion: string | null;
}

export interface CheckpointTab {
  tabId: string;
  title: string;
  fileId: string | null;
  mode: DocumentMode | null;
  position: SourcePosition;
  draft: WorkspaceDraft | null;
  retainDraft?: boolean;
}

export interface RestoredTab extends CheckpointTab {
  file: FileSnapshot | null;
  issue: DesktopErrorCode | null;
}

export interface WorkspaceRestoration {
  generation: number;
  activeTabId: string | null;
  tabs: RestoredTab[];
  folders: RestoredFolder[];
  sidebars: SidebarState;
  issues: DesktopErrorCode[];
}

export interface WorkspaceCheckpoint {
  generation: number;
  sequence: number;
  activeTabId: string | null;
  tabs: CheckpointTab[];
  folders: FolderTree[];
  sidebars: SidebarState;
}

export interface CheckpointReceipt {
  sequence: number;
  draftFailures: { tabId: string; code: DesktopErrorCode }[];
}

export interface SaveAsInput {
  suggestedName: string;
  openFileIds: string[];
  markdown: string;
  editRevision: number;
}

export interface SaveAsReceipt {
  file: FileSnapshot;
  editRevision: number;
}

export type SaveAsOutcome =
  | { kind: 'saved'; receipt: SaveAsReceipt }
  | { kind: 'replace'; token: number; target: FileSnapshot };

export interface ReplaceFileInput {
  token: number;
  markdown: string;
  editRevision: number;
}

const WORKSPACE_COMMANDS = [
  'new-document',
  'open-file',
  'open-folder',
  'save',
  'save-as',
  'close-tab',
  'open-settings',
  'toggle-mode',
  'undo',
  'redo',
] as const;
export type WorkspaceCommand = (typeof WORKSPACE_COMMANDS)[number];

export function isWorkspaceCommand(value: unknown): value is WorkspaceCommand {
  return WORKSPACE_COMMANDS.some((command) => command === value);
}

export interface DocumentFiles {
  chooseFiles(): Promise<OpenBatch>;
  takeOpenRequests(): Promise<OpenBatch>;
  onOpenRequests(listener: () => void): Promise<() => void>;
  chooseFolders(): Promise<OpenedFolders>;
  listFolder(folderId: string, path: string[]): Promise<FolderEntry[]>;
  searchFolders(folderIds: string[], query: string): Promise<FolderSearchResult>;
  listRecentFiles(): Promise<RecentFile[]>;
  openRecentFile(id: string): Promise<FileSnapshot>;
  openFolderFile(folderId: string, path: string[]): Promise<FileSnapshot>;
  readFile(fileId: string): Promise<FileSnapshot>;
  openDocumentLink(
    fileId: string,
    relative: string,
    folderIds: readonly string[],
  ): Promise<FileSnapshot>;
  openWebLink(url: string): Promise<void>;
  saveFile(input: SaveFileInput): Promise<SaveFileResult>;
  saveAs(input: SaveAsInput): Promise<SaveAsOutcome | null>;
  replaceFile(input: ReplaceFileInput): Promise<SaveAsReceipt>;
  restoreWorkspace(): Promise<WorkspaceRestoration>;
  checkpointWorkspace(input: WorkspaceCheckpoint): Promise<CheckpointReceipt>;
  onCloseRequested(listener: () => void): Promise<() => void>;
  finishClose(): Promise<void>;
}
import type { TranslationGateway } from './translation';

export type {
  TranslationConfig,
  TranslationGateway,
  TranslationRequest,
  TranslationSettings,
  TranslationSettingsInput,
} from './translation';
