import { vi } from 'vitest';
import { TemporalDeployment, versionedWorker } from '../lib';
it('protects deployment updates with concurrency tokens', async () => {
  const set = vi.fn();
  const d = new TemporalDeployment(
    {
      options: { namespace: 'blue' },
      workflowService: {
        setWorkerDeploymentRampingVersion: set,
        setWorkerDeploymentCurrentVersion: set,
      },
    } as never,
    'orders',
  );
  expect(
    versionedWorker('orders', 'v2', 'PINNED').workerDeploymentOptions
      .useWorkerVersioning,
  ).toBe(true);
  const token = Uint8Array.of(3);
  expect(() => d.ramp('v2', 101, token)).toThrow();
  expect(() => d.promote('v2', new Uint8Array())).toThrow();
  await d.ramp('v2', 20, token);
  await d.promote('v2', token);
  expect(set).toHaveBeenCalledWith(
    expect.objectContaining({
      percentage: 20,
      buildId: 'v2',
      namespace: 'blue',
      conflictToken: token,
    }),
  );
});
