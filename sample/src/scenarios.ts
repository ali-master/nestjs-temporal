import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { test, before, after } from 'node:test';
import { Module, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Client, getTemporalClientToken } from '@usex/nestjs-temporal';
import {
  TemporalModule,
  getTemporalWorkerToken,
  TemporalWorker,
} from '@usex/nestjs-temporal/worker';
import {
  WithStartWorkflowOperation,
  WorkflowFailedError,
  WorkflowExecutionAlreadyStartedError,
  WorkflowUpdateFailedError,
} from '@temporalio/client';
import { defineSearchAttributeKey } from '@temporalio/common';
import { diagnostics } from './observability';
import { Orders, normalize } from './orders';
import { GreetingActivitiesModule } from './worker.module';
import { status, approve, decide } from './messages';
import type * as workflows from './advanced';
import { eventually, scheduled } from './schedule';

const metrics = diagnostics();
const address = process.argv[2] ?? 'localhost:7233';
const taskQueue = 'example-' + randomUUID();
const other = 'second-' + randomUUID();
const workflowBundle = { codePath: join(__dirname, 'bundle.js') };
const options = () => ({
  taskQueue,
  workflowId: randomUUID(),
  workflowExecutionTimeout: '40s' as const,
});
@Module({
  imports: [
    GreetingActivitiesModule,
    TemporalModule.forRoot({
      address,
      namespace: 'default',
      client: metrics.client,
    }),
    TemporalModule.forRootAsync({
      name: 'east',
      useFactory: () => ({ address, namespace: 'second' }),
    }),
    TemporalModule.registerWorker({
      ...metrics.worker,
      taskQueue,
      workflowBundle,
      activities: { normalize },
    }),
    TemporalModule.registerWorkerAsync({
      name: 'orders',
      useFactory: () => ({
        taskQueue: taskQueue + '-activities',
        maxHeartbeatThrottleInterval: 100,
      }),
    }),
    TemporalModule.registerWorker({
      name: 'other',
      connectionName: 'east',
      taskQueue: other,
      workflowBundle,
      activities: { greet: async (name: string) => 'Second ' + name },
    }),
  ],
  providers: [Orders],
})
class Examples {}
let app: INestApplicationContext;
let client: Client;
let store: Orders;
before(async () => {
  app = await NestFactory.createApplicationContext(Examples, {
    logger: false,
    abortOnError: false,
  });
  client = app.get(getTemporalClientToken());
  store = app.get(Orders);
});
after(async () => {
  await app?.close();
});
test('routing, visibility, typed handles and reuse', async () => {
  const worker = app.get<TemporalWorker>(getTemporalWorkerToken());
  await eventually(() => worker.ready);
  const ref = defineSearchAttributeKey('OrderRef', 'KEYWORD');
  const start = options();
  const handle = await client.workflow.start<typeof workflows.hello>('hello', {
    ...start,
    args: ['Ada'],
    typedSearchAttributes: [{ key: ref, value: start.workflowId }],
    memo: { demo: true },
    staticSummary: 'Local test',
  });
  assert.equal(await handle.result(), 'Hello, Ada!');
  for (const value of Object.values(metrics.counters)) assert.ok(value > 0);
  const info = await handle.describe();
  assert.equal(info.typedSearchAttributes.get(ref), start.workflowId);
  assert.equal(info.memo?.demo, true);
  assert.ok((await handle.fetchHistory()).events?.length);
  await eventually(async () => {
    for await (const row of client.workflow.list({
      query: "OrderRef = '" + start.workflowId + "'",
    }))
      if (row.workflowId === start.workflowId) return true;
    return false;
  });
  await assert.rejects(
    client.workflow.start('hello', {
      ...start,
      args: ['Ada'],
      workflowIdReusePolicy: 'REJECT_DUPLICATE',
    }),
    WorkflowExecutionAlreadyStartedError,
  );
  const east = app.get<Client>(getTemporalClientToken('east'));
  assert.equal(
    await east.workflow.execute('hello', {
      ...start,
      taskQueue: other,
      args: ['Ada'],
    }),
    'Second Ada',
  );
});
test('retry, local normalization and compensation', async () => {
  const key = randomUUID();
  assert.equal(
    await client.workflow.execute<typeof workflows.order>('order', {
      ...options(),
      args: [' ' + key, false],
    }),
    2,
  );
  assert.ok(store.reserved.has(key));
  const failed = randomUUID();
  await assert.rejects(
    client.workflow.execute('order', { ...options(), args: [failed, true] }),
    WorkflowFailedError,
  );
  assert.ok(store.refunded.has(failed) && !store.reserved.has(failed));
});
test('query, conflict, validator and accepted update handle', async () => {
  const start = options();
  const h = await client.workflow.start('approval', start);
  assert.equal(await h.query(status), 'pending');
  await assert.rejects(
    client.workflow.start('approval', start),
    WorkflowExecutionAlreadyStartedError,
  );
  await assert.rejects(
    h.executeUpdate(decide, { args: ['invalid'] }),
    WorkflowUpdateFailedError,
  );
  const update = await h.startUpdate(decide, {
    args: ['rejected'],
    waitForStage: 'ACCEPTED',
  });
  assert.equal(await update.result(), 'rejected');
  assert.equal(await h.result(), 'rejected');
});
test('signal and update with start and external handle', async () => {
  const h = await client.workflow.signalWithStart('approval', {
    ...options(),
    signal: approve,
  });
  assert.equal(await h.result(), 'approved');
  const op = new WithStartWorkflowOperation<typeof workflows.approval>(
    'approval',
    { ...options(), workflowIdConflictPolicy: 'USE_EXISTING' },
  );
  assert.equal(
    await client.workflow.executeUpdateWithStart(decide, {
      startWorkflowOperation: op,
      args: ['approved'],
    }),
    'approved',
  );
  assert.equal(await (await op.workflowHandle()).result(), 'approved');
  const external = await client.workflow.start('approval', options());
  await client.workflow.execute('notify', {
    ...options(),
    args: [external.workflowId],
  });
  assert.equal(await external.result(), 'approved');
});
test('children, fan-in, timer and continue-as-new', async () => {
  assert.deepEqual(
    await client.workflow.execute('fanout', {
      ...options(),
      args: [['Ada', 'Lin']],
    }),
    ['Hello, Ada!', 'Hello, Lin!'],
  );
  const h = await client.workflow.start('pages', { ...options(), args: [2] });
  assert.equal(await h.result(), 'finished');
  assert.equal(
    (
      await client.workflow
        .getHandle(h.workflowId, h.firstExecutionRunId)
        .describe()
    ).status.name,
    'CONTINUED_AS_NEW',
  );
});
test('cancellation, heartbeat and termination', async () => {
  const id = randomUUID();
  const h = await client.workflow.start('tracking', {
    ...options(),
    args: [id],
  });
  await eventually(() => store.progress.has(id));
  await h.cancel();
  await assert.rejects(h.result(), WorkflowFailedError);
  assert.ok(store.cancelled.has(id));
  const stopped = await client.workflow.start('approval', options());
  await stopped.terminate('demo');
  assert.equal((await stopped.describe()).status.name, 'TERMINATED');
});
test('asynchronous completion by task token', async () => {
  const key = randomUUID();
  const h = await client.workflow.start('delegated', {
    ...options(),
    args: [key],
  });
  await eventually(() => store.pending.has(key));
  const token = store.pending.get(key)!;
  await client.activity.heartbeat(token, 'processing');
  await client.activity.complete(token, 'ok');
  assert.equal(await h.result(), 'ok');
  store.pending.delete(key);
});
test('schedule update, trigger, backfill, pause and deletion', async () =>
  scheduled(client, taskQueue));

test('standalone activity through the native client', async () => {
  assert.equal(
    await client.activity.execute<string>('greet', {
      id: randomUUID(),
      taskQueue,
      args: ['Solo'],
      startToCloseTimeout: '10s',
      scheduleToCloseTimeout: '20s',
    }),
    'Hello, Solo!',
  );
});
