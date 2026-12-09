import type { LanguageFn } from 'highlight.js';

type Loader = () => Promise<{ default: LanguageFn }>;

const loaders = {
  bash: () => import('highlight.js/lib/languages/bash'),
  cpp: () => import('highlight.js/lib/languages/cpp'),
  css: () => import('highlight.js/lib/languages/css'),
  diff: () => import('highlight.js/lib/languages/diff'),
  java: () => import('highlight.js/lib/languages/java'),
  javascript: () => import('highlight.js/lib/languages/javascript'),
  json: () => import('highlight.js/lib/languages/json'),
  kotlin: () => import('highlight.js/lib/languages/kotlin'),
  markdown: () => import('highlight.js/lib/languages/markdown'),
  python: () => import('highlight.js/lib/languages/python'),
  rust: () => import('highlight.js/lib/languages/rust'),
  sql: () => import('highlight.js/lib/languages/sql'),
  typescript: () => import('highlight.js/lib/languages/typescript'),
  xml: () => import('highlight.js/lib/languages/xml'),
  yaml: () => import('highlight.js/lib/languages/yaml'),
} satisfies Record<string, Loader>;

type Language = keyof typeof loaders;

const aliases: Partial<Record<string, Language>> = {
  c: 'cpp',
  'c++': 'cpp',
  html: 'xml',
  js: 'javascript',
  jsx: 'javascript',
  jsonc: 'json',
  kt: 'kotlin',
  md: 'markdown',
  py: 'python',
  rs: 'rust',
  sh: 'bash',
  shell: 'bash',
  ts: 'typescript',
  tsx: 'typescript',
  yml: 'yaml',
  zsh: 'bash',
};
const installed = new Map<Language, Promise<void>>();
const engine = () => import('highlight.js/lib/core').then((module) => module.default);

export async function highlightMarkup(source: string, info: string): Promise<string | null> {
  const [label = ''] = info.trim().toLowerCase().split(/\s+/, 1);
  const language = Object.hasOwn(aliases, label) ? aliases[label] : label;
  if (!language || !Object.hasOwn(loaders, language)) return null;
  const key = language as Language;
  const highlighter = await engine();
  let registration = installed.get(key);
  if (!registration) {
    registration = loaders[key]().then(({ default: definition }) =>
      highlighter.registerLanguage(key, definition),
    );
    installed.set(key, registration);
    void registration.catch(() => installed.delete(key));
  }
  await registration;
  return highlighter.highlight(source, { language: key, ignoreIllegals: true }).value;
}
