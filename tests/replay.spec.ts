import {
  replayFiles,
  withTimeSkipping,
  TestWorkflowEnvironment,
} from '../lib/testing';
import { vi } from 'vitest';
import { resolve } from 'node:path';
it('replays the captured history and reports missing paths', async () => {
  const opts = { workflowsPath: resolve('sample/src/workflows.ts') };
  await replayFiles(opts, ['tests/fixtures/hello.json']);
  await expect(replayFiles(opts, ['missing.json'])).rejects.toThrow(
    'missing.json',
  );
});
it('closes the time server after a failure', async () => {
  const teardown = vi.fn();
  const spy = vi
    .spyOn(TestWorkflowEnvironment, 'createTimeSkipping')
    .mockResolvedValue({ teardown } as unknown as TestWorkflowEnvironment);
  try {
    await expect(
      withTimeSkipping(async () => {
        throw Error('failed');
      }),
    ).rejects.toThrow('failed');
    expect(teardown).toHaveBeenCalledOnce();
  } finally {
    spy.mockRestore();
  }
});
