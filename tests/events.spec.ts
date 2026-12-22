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
