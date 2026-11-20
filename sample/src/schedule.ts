import { strict as assert } from 'node:assert';
import { ScheduleNotFoundError } from '@temporalio/client';
import type { Client } from '@usex/nestjs-temporal';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

export async function eventually(check: () => Promise<boolean> | boolean) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await check()) return;
    await delay(150);
  }
  throw new Error('Condition did not become true in 12s');
}

export async function scheduled(client: Client, taskQueue: string) {
  const scheduleId = randomUUID();
  const handle = await client.schedule.create({
    scheduleId,
    spec: { intervals: [{ every: '1h' }], timezone: 'UTC' },
    action: {
      type: 'startWorkflow',
      workflowType: 'hello',
      taskQueue,
      args: ['Timer'],
      workflowExecutionTimeout: '30s',
    },
    policies: { overlap: 'SKIP', catchupWindow: '1m' },
    state: { paused: true },
  });
  try {
    assert.equal((await handle.describe()).state.paused, true);
    await handle.update((prev) => ({
      ...prev,
      spec: { calendars: [{ hour: 12, minute: 0 }], timezone: 'UTC' },
    }));
    await handle.unpause('demo');
    await handle.trigger();
    await eventually(
      async () => !!(await handle.describe()).info.recentActions.length,
    );
    const action = (await handle.describe()).info.recentActions.at(-1)!;
    const result = await client.workflow
      .getHandle(
        action.action.workflow.workflowId,
        action.action.workflow.firstExecutionRunId,
      )
      .result();
    assert.equal(result, 'Hello, Timer!');
    const end = new Date();
    await handle.backfill({ start: new Date(+end - 86400000), end });
    await eventually(
      async () => (await handle.describe()).info.recentActions.length >= 2,
    );
    await handle.pause('done');
    assert.equal((await handle.describe()).state.paused, true);
  } finally {
    await handle.delete();
  }
  await assert.rejects(handle.describe(), ScheduleNotFoundError);
}
