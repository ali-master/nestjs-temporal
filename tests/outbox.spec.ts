import { TemporalOutbox } from '../lib/outbox';
import { vi } from 'vitest';
const row = {
  workflow_id: 'id',
  workflow_type: 'order',
  args: [1],
  queue: 'orders',
  attempts: 2,
};
it('binds data, retries failed deliveries, detects expired leases and rejects conflicts', async () => {
  const db = vi.fn().mockResolvedValue([row]);
  const start = vi.fn().mockRejectedValue(Error('retry'));
  const box = new TemporalOutbox(db, { workflow: { start } } as never);
  const options = { workflowId: 'id', taskQueue: 'q', args: ["'"] as [string] };
  await box.enqueue(db, 'order', options);
  expect(db.mock.calls[0][1][3]).toBe(JSON.stringify(options.args));
  expect(await box.dispatchOne()).toBe('pending');
  expect(await box.dispatchOne({ maxAttempts: 2 })).toBe('dead');
  start.mockResolvedValue({});
  db.mockResolvedValueOnce([row]).mockResolvedValueOnce([]);
  expect(await box.dispatchOne()).toBe('stale');
  expect(start).toHaveBeenCalledWith(
    'order',
    expect.objectContaining({ workflowIdReusePolicy: 'REJECT_DUPLICATE' }),
  );
  await expect(box.enqueue(async () => [], 'order', options)).rejects.toThrow(
    'reused',
  );
  await expect(box.dispatchOne({ leaseMs: 0 })).rejects.toThrow();
});
