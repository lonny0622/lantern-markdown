import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const fixture = JSON.parse(
  await readFile(new URL('../tests/fixtures/workspace-ipc.json', import.meta.url), 'utf8'),
);
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const responses = await vite.ssrLoadModule('/src/platform/tauri/workspace-response.ts');
  const { toDesktopError } = await vite.ssrLoadModule('/src/platform/contract/index.ts');
  assert.ok(responses.isOpenBatch(fixture.openBatch));
  assert.ok(responses.isRestoration(fixture.restoration));
  assert.ok(responses.isSaveReceipt(fixture.saveReceipt, 7));
  assert.ok(responses.isCheckpointReceipt(fixture.checkpointReceipt, 11));
  assert.deepEqual(toDesktopError(fixture.conflict), fixture.conflict);
  assert.equal(responses.isSaveReceipt(fixture.saveReceipt, 8), false);
  assert.equal(responses.isCheckpointReceipt(fixture.checkpointReceipt, 10), false);
  assert.equal(
    responses.isOpenBatch({
      ...fixture.openBatch,
      failures: [{ ...fixture.openBatch.failures[0], error: { code: 'unknown' } }],
    }),
    false,
  );
  assert.equal(
    responses.isRestoration({
      ...fixture.restoration,
      tabs: [{ ...fixture.restoration.tabs[0], position: { offset: 2.5, scrollTop: 0 } }],
    }),
    false,
  );
  console.log('Workspace IPC contract fixtures passed.');
} finally {
  await vite.close();
}
