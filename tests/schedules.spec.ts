import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { ScheduleAlreadyRunning } from '@temporalio/client';
import {
  TemporalSchedule,
  TemporalSchedules,
  TemporalScheduleModule,
  getTemporalClientToken,
  TemporalModule,
} from '../lib';
@TemporalSchedule({
  id: 'day',
  cron: '0 8 * * *',
  workflow: 'report',
  taskQueue: 'q',
})
class Daily {}
it('guards schedule updates and preserves pause state', async () => {
  const state = { paused: true, note: 'maintenance' };
  const handle = {
    update: vi.fn(async (f) => f({ state })),
    pause: vi.fn(),
    unpause: vi.fn(),
    trigger: vi.fn(),
    backfill: vi.fn(),
  };
  const schedule = {
    create: vi
      .fn()
      .mockRejectedValue(new ScheduleAlreadyRunning('exists', 'day')),
    getHandle: () => handle,
  };
  const app = await Test.createTestingModule({
    imports: [
      TemporalModule.forRoot(),
      TemporalScheduleModule.register({
        mode: 'reconcile',
        withLeadership: (fn) => fn(),
      }),
    ],
    providers: [Daily],
  })
    .overrideProvider(getTemporalClientToken())
    .useValue({ schedule })
    .compile();
  try {
    await app.init();
    expect(schedule.create).toHaveBeenCalledOnce();
    expect(await handle.update.mock.results[0].value).toMatchObject({
      state,
      action: { workflowType: 'report' },
    });
    const svc = app.get(TemporalSchedules);
    await svc.pause('day');
    await svc.resume('day');
    await svc.trigger('day');
    await svc.backfill('day', []);
    for (const fn of Object.values(handle)) expect(fn).toHaveBeenCalledOnce();
  } finally {
    await app.close();
  }
});
