import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { expect, expectTypeOf, it, vi } from 'vitest';
import {
  getTemporalClientToken,
  provideWorkflow,
  TemporalModule,
  TemporalWorkflow,
} from '../lib';
import { Greeter, GreetingsModule, HelloWorkflow } from '../sample/src/service';

abstract class Report extends TemporalWorkflow<
  (id: number) => Promise<string>
> {}
@Injectable()
class Consumer {
  constructor(readonly report: Report) {}
}

it('injects a workflow by class, uses the named client and retains native handles and errors', async () => {
  const handle = { result: async () => 'ok' };
  const failure = new Error('rejected');
  const workflow = {
    start: vi.fn().mockResolvedValue(handle),
    execute: vi.fn().mockRejectedValue(failure),
  };
  const app = await Test.createTestingModule({
    providers: [
      { provide: getTemporalClientToken('east'), useValue: { workflow } },
      provideWorkflow(Report, 'report', 'east'),
      Consumer,
    ],
  }).compile();
  try {
    const { report } = app.get(Consumer);
    const options = {
      taskQueue: 'reports',
      workflowId: 'r1',
      args: [1] as [number],
    };
    const started = await report.start(options);
    expect(started).toBe(handle);
    expectTypeOf(started.result()).toEqualTypeOf<Promise<string>>();
    expectTypeOf<Parameters<Report['start']>[0]['args']>().toEqualTypeOf<
      [id: number] | readonly [id: number]
    >();
    expect(workflow.start).toHaveBeenCalledWith('report', options);
    await expect(report.execute(options)).rejects.toBe(failure);
    expect(workflow.execute).toHaveBeenCalledWith('report', options);
  } finally {
    await app.close();
  }
});

it('overrides the workflow token with no Temporal root, client or worker', async () => {
  const start = vi.fn().mockResolvedValue({ result: async () => 'mocked' });
  const app = await Test.createTestingModule({ imports: [GreetingsModule] })
    .overrideProvider(HelloWorkflow)
    .useValue({ start })
    .compile();
  try {
    expect(await app.get(Greeter).run('Ada')).toBe('mocked');
    expect(start).toHaveBeenCalledWith(
      expect.objectContaining({ args: ['Ada'], taskQueue: 'greetings' }),
    );
  } finally {
    await app.close();
  }
});

it('rejects empty names and a worker-only root', async () => {
  expect(() => provideWorkflow(Report, ' ')).toThrow('workflow type');
  await expect(
    Test.createTestingModule({
      imports: [TemporalModule.forRoot({ client: false })],
      providers: [provideWorkflow(Report, 'report')],
    }).compile(),
  ).rejects.toThrow('enabled Temporal client');
});
