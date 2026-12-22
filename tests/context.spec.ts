import { TemporalActivityContext } from '../lib/worker';
import { MockActivityEnvironment } from '@temporalio/testing';
it('isolates concurrent executions', async () => {
  const ctx = new TemporalActivityContext();
  const ids = await Promise.all(
    ['a', 'b'].map((activityId) =>
      new MockActivityEnvironment({ activityId }).run(async () => {
        await Promise.resolve();
        ctx.heartbeat(1);
        return ctx.activityId;
      }),
    ),
  );
  expect(ids).toEqual(['a', 'b']);
  expect(() => ctx.info).toThrow();
});
