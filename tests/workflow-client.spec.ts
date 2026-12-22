import { Test } from '@nestjs/testing';
import { defineQuery, defineSignal, defineUpdate } from '@temporalio/workflow';
import {
  TemporalWorkflow,
  TemporalModule,
  getTemporalClientToken,
} from '../lib';
import { vi, expectTypeOf } from 'vitest';
abstract class Order extends TemporalWorkflow<
  (id: number) => Promise<string>
> {}
const f = {
  workflow: Order,
  name: 'order',
  taskQueue: 'q',
  workflowId: (id: number) => 'o-' + id,
  workflowExecutionTimeout: '1h' as const,
};
it('routes feature operations through the selected handle', async () => {
  const handle = {
    result: async () => 'ok',
    query: vi.fn(),
    signal: vi.fn(),
    startUpdate: async () => ({ result: async () => 5 }),
    describe: vi.fn(),
    terminate: vi.fn(),
    cancel: vi.fn(),
  };
  const workflow = {
    start: vi.fn(),
    execute: vi.fn(),
    getHandle: vi.fn(() => handle),
    signalWithStart: vi.fn(),
    startUpdateWithStart: vi.fn(),
  };
  const app = await Test.createTestingModule({
    imports: [TemporalModule.forRoot(), TemporalModule.forFeature([f])],
  })
    .overrideProvider(getTemporalClientToken())
    .useValue({ workflow })
    .compile();
  try {
    const w = app.get(Order);
    await w.start(3);
    await w.execute(3);
    const options = {
      taskQueue: 'q',
      workflowId: 'o-3',
      args: [3] as [number],
      workflowExecutionTimeout: '1h' as const,
    };
    for (const fn of [workflow.start, workflow.execute])
      expect(fn).toHaveBeenCalledWith('order', options);
    await w.signal('x', defineSignal<[string]>('send'), 'a');
    expectTypeOf(w.query('x', defineQuery<boolean>('ready'))).toEqualTypeOf<
      Promise<boolean>
    >();
    const update = defineUpdate<number, [number]>('count');
    expect(await w.update('x', update, 1)).toBe(5);
    expect(await w.result('x')).toBe('ok');
    await w.cancel('x');
    await w.describe('x');
    await w.terminate('x', 'why');
    expect(handle.terminate).toHaveBeenCalledWith('why');
    await w.signalWithStart({ ...options, signal: 'ping', signalArgs: [] });
    await w.startUpdateWithStart(
      update,
      { ...options, workflowIdConflictPolicy: 'USE_EXISTING' },
      { args: [5] },
    );
    expect(workflow.startUpdateWithStart).toHaveBeenCalledWith(
      update,
      expect.objectContaining({
        startWorkflowOperation: expect.objectContaining({
          workflowTypeOrFunc: 'order',
        }),
      }),
    );
    expect(() => TemporalModule.forFeature([f, f])).toThrow('Duplicate');
  } finally {
    await app.close();
  }
});

it('keeps queue and id fields inside the workflow payload', async () => {
  type Input = { taskQueue: string; workflowId: string };
  abstract class ImportJob extends TemporalWorkflow<
    (input: Input) => Promise<void>
  > {}
  const start = vi.fn();
  const app = await Test.createTestingModule({
    imports: [
      TemporalModule.forRoot(),
      TemporalModule.forFeature([
        f,
        {
          workflow: ImportJob,
          name: 'importJob',
          taskQueue: 'trusted',
          workflowId: 'job-1',
        },
      ]),
    ],
  })
    .overrideProvider(getTemporalClientToken())
    .useValue({ workflow: { start } })
    .compile();
  try {
    const data = { taskQueue: 'other', workflowId: 'foreign' };
    await app.get(ImportJob).start(data);
    expect(start).toHaveBeenCalledWith('importJob', {
      taskQueue: 'trusted',
      workflowId: 'job-1',
      args: [data],
    });
  } finally {
    await app.close();
  }
  // @ts-expect-error Order workflow identifiers receive a numeric ID
  TemporalModule.forFeature([{ ...f, workflowId: (id: string) => id }]);
});
