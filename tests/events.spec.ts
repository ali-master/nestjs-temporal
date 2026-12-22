import { Logger } from '@nestjs/common';
import { vi } from 'vitest';
import { TemporalWorker } from '../lib/worker';
import { ActivityExplorer } from '../lib/worker/activities';
it('reports failed startup and idempotent shutdown', async () => {
  const w = new TemporalWorker(
    'bad',
    {},
    { taskQueue: ' ' },
    {} as ActivityExplorer,
  );
  const events: string[] = [];
  for (const event of ['starting', 'failed', 'stopping', 'stopped'] as const)
    w.on(event, () => events.push(event));
  await expect(w.start()).rejects.toThrow();
  await Promise.all([w.stop(), w.stop()]);
  expect(events).toEqual(['starting', 'failed', 'stopping', 'stopped']);
});

it('drains once even when observers throw or reject', async () => {
  const logger = vi.spyOn(Logger, 'error').mockImplementation(() => {});
  try {
    const worker = new TemporalWorker(
      'jobs',
      {},
      { taskQueue: 'jobs' },
      {} as ActivityExplorer,
    );
    const stopped = vi.fn();
    worker.once('stopping', () => {
      throw new Error('private');
    });
    worker.on('stopping', async () => {
      throw new Error('private');
    });
    worker.once('stopped', stopped);
    await worker.stop();
    await worker.stop();
    expect(worker.listenerCount('stopped')).toBe(0);
    expect(stopped).toHaveBeenCalledOnce();
    expect(logger).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(logger.mock.calls)).not.toContain('private');
  } finally {
    logger.mockRestore();
  }
});
