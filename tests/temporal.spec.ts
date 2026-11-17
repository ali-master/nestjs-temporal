import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Worker } from '@temporalio/worker';
import { Client, getTemporalClientToken } from '@usex/nestjs-temporal';
import { TemporalModule } from '@usex/nestjs-temporal/worker';
import {
  MockActivityEnvironment,
  TestWorkflowEnvironment,
} from '@usex/nestjs-temporal/testing';
import { Orders } from '../sample/src/orders';
import { it, expect } from 'vitest';

it('replays a sanitized capture from before hello-delay-v1', async () => {
  const history = JSON.parse(readFileSync('tests/fixtures/hello.json', 'utf8'));
  await Worker.runReplayHistory(
    { workflowsPath: resolve('sample/dist/workflows.js') },
    history,
  );
});
it('bundles the TypeScript entry without Nest or native worker modules', async () => {
  const { bundleWorkflowCode } = await import('@temporalio/worker');
  const { code } = await bundleWorkflowCode({
    workflowsPath: resolve('sample/src/advanced.ts'),
  });
  expect(code).not.toMatch(
    /@nestjs\/|@temporalio\/(core-bridge|worker)\/|@usex\/nestjs-temporal/,
  );
});
it('observes heartbeats and cancellation in the SDK activity environment', async () => {
  const env = new MockActivityEnvironment();
  const tasks = new Orders();
  const beats: number[] = [];
  env.on('heartbeat', (value) => {
    beats.push(value);
    env.cancel();
  });
  await expect(env.run(tasks.track.bind(tasks), 'mock')).rejects.toThrow();
  expect(beats).toEqual([1]);
  expect(tasks.cancelled.has('mock')).toBe(true);
});
it('skips a day in a real Nest worker, preserving borrowed connections', async () => {
  const env = await TestWorkflowEnvironment.createTimeSkipping();
  const taskQueue = randomUUID();
  try {
    const app = await Test.createTestingModule({
      imports: [
        TemporalModule.forRoot({
          connection: env.connection,
          namespace: env.namespace,
        }),
        TemporalModule.registerWorker({
          taskQueue,
          connection: env.nativeConnection,
          workflowsPath: resolve('sample/dist/advanced.js'),
        }),
      ],
    }).compile();
    try {
      await app.init();
      const handle = await app
        .get<Client>(getTemporalClientToken())
        .workflow.start('approval', {
          workflowId: randomUUID(),
          args: [86400000],
          taskQueue,
        });
      expect(await handle.query('status')).toBe('pending');
      await env.sleep('25h');
      expect(await handle.result()).toBe('expired');
    } finally {
      await app.close();
    }
    await env.connection.ensureConnected();
    await env.nativeConnection.ensureConnected();
  } finally {
    await env.teardown();
  }
}, 60000);

it('drains an in-flight workflow activity before releasing its native worker', async () => {
  const env = await TestWorkflowEnvironment.createTimeSkipping();
  const taskQueue = randomUUID();
  const started = Promise.withResolvers<void>(),
    ready = Promise.withResolvers<void>();
  const app = await Test.createTestingModule({
    imports: [
      TemporalModule.forRoot({
        connection: env.connection,
        namespace: env.namespace,
      }),
      TemporalModule.registerWorker({
        taskQueue,
        connection: env.nativeConnection,
        workflowsPath: resolve('sample/dist/workflows.js'),
        shutdownGraceTime: '3s',
        shutdownForceTime: '8s',
        activities: {
          async greet() {
            started.resolve();
            await ready.promise;
            return 'drained';
          },
        },
      }),
    ],
  }).compile();
  try {
    await app.init();
    const handle = await env.client.workflow.start('hello', {
      taskQueue,
      workflowId: randomUUID(),
      args: ['Ada'],
    });
    await started.promise;
    const closing = app.close();
    setTimeout(() => ready.resolve(), 100);
    await closing;
    const history = await handle.fetchHistory();
    expect(
      history.events?.some(
        (event) => event.activityTaskCompletedEventAttributes,
      ),
    ).toBe(true);
  } finally {
    ready.resolve();
    await app.close();
    await env.teardown();
  }
}, 30000);
