import { saga } from '../lib/workflow';
import { CancellationScope } from '@temporalio/workflow';
import { vi } from 'vitest';
it('unwinds in reverse order and preserves compensation failures', async () => {
  const spy = vi
    .spyOn(CancellationScope, 'nonCancellable')
    .mockImplementation((fn) => fn());
  const calls: number[] = [];
  try {
    expect(
      await saga(async (defer) => {
        defer(async () => calls.push(0));
        return 5;
      }),
    ).toBe(5);
    await expect(
      saga(async (defer) => {
        defer(async () => calls.push(1));
        defer(async () => {
          calls.push(2);
          throw Error('undo');
        });
        throw Error('cause');
      }),
    ).rejects.toMatchObject({ errors: [Error('cause'), Error('undo')] });
    expect(calls).toEqual([2, 1]);
  } finally {
    spy.mockRestore();
  }
});
