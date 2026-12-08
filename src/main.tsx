import { startWorkspace } from './app/bootstrap';

void startWorkspace().catch((error: unknown) => {
  console.error('Workspace could not be shown', error);
});
