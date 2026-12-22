import {
  TemporalWorkerManager,
  TemporalWorkerManagerModule,
  TemporalModule,
} from '../lib/worker';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { Worker } from '@temporalio/worker';
it('protects pool names, restarts and drains dynamic workers', async () => {
  const shutdown = vi.fn();
  const spy = vi
    .spyOn(Worker, 'create')
    .mockResolvedValue({
      run: () => Promise.resolve(),
      getState: () => 'RUNNING',
      shutdown,
    } as unknown as Worker);
  const app = await Test.createTestingModule({
    imports: [
      TemporalModule.forRoot({ client: false }),
      TemporalWorkerManagerModule,
    ],
  }).compile();
  try {
    await app.init();
    const m = app.get(TemporalWorkerManager);
    const opts = {
      name: 'east',
      connection: {} as never,
      taskQueue: 'q',
      activities: { ping: () => 1 },
    };
    await m.start(opts);
    await expect(m.start(opts)).rejects.toThrow('Duplicate');
    expect(m.list()).toEqual(['east']);
    await m.stop('east');
    await m.start(opts);
    await app.close();
    expect(shutdown).toHaveBeenCalledTimes(2);
    await expect(m.start(opts)).rejects.toThrow('closing');
  } finally {
    spy.mockRestore();
  }
});
