module.exports = {
  forbidden: [
    {
      name: 'no-circular-dependencies',
      severity: 'error',
      from: { path: '^src/' },
      to: { circular: true },
    },
    {
      name: 'no-unresolved-dependencies',
      severity: 'error',
      from: { path: '^src/' },
      to: { couldNotResolve: true },
    },
    {
      name: 'use-tauri-adapter',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/platform/tauri/' },
      to: { path: '(^|/)@tauri-apps/' },
    },
    {
      name: 'no-peer-feature-dependencies',
      severity: 'error',
      from: { path: '^src/features/([^/]+)/' },
      to: { path: '^src/features/', pathNot: '^src/features/$1/' },
    },
    {
      name: 'use-feature-entry-point',
      severity: 'error',
      from: { path: '^src/app/' },
      to: { path: '^src/features/', pathNot: '^src/features/[^/]+/index\\.ts$' },
    },
    {
      name: 'host-adapters-are-selected-at-bootstrap',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/(app/bootstrap|platform/(tauri|browser))/' },
      to: { path: '^src/platform/(tauri|browser)/' },
    },
    {
      name: 'feature-layer-direction',
      severity: 'error',
      from: { path: '^src/features/' },
      to: { path: '^src/(app|platform/tauri)/' },
    },
    {
      name: 'shared-ui-layer-direction',
      severity: 'error',
      from: { path: '^src/ui/' },
      to: { path: '^src/(app|features|platform)/' },
    },
    {
      name: 'platform-layer-direction',
      severity: 'error',
      from: { path: '^src/platform/' },
      to: { path: '^src/(app|features|ui)/' },
    },
    {
      name: 'platform-contract-independence',
      severity: 'error',
      from: { path: '^src/platform/contract/' },
      to: { path: '^src/platform/tauri/' },
    },
  ],
  options: {
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'browser', 'require', 'node', 'default', 'types'],
    },
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
  },
};
