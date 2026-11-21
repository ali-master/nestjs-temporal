import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Client, getTemporalClientToken } from '@usex/nestjs-temporal';
import { TemporalModule } from '@usex/nestjs-temporal/worker';
import { randomUUID } from 'node:crypto';
import { service, operation, serviceHandler } from 'nexus-rpc';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

const address = process.argv[2] ?? 'localhost:7233';
if (!/^(localhost|127\.0\.0\.1):\d+$/.test(address))
  throw new Error('Local operator demo only');
const taskQueue = 'nexus-' + randomUUID();
const greetings = service('Demo', { hello: operation<string, string>() });
const handler = serviceHandler(greetings, {
  hello: async (_ctx, input) => 'Hello, ' + input + '!',
});

@Module({
  imports: [
    TemporalModule.forRoot({ address }),
    TemporalModule.registerWorker({ taskQueue, nexusServices: [handler] }),
  ],
})
class OperatorModule {}

test('list batch jobs and deployments, call a temporary Nexus endpoint', async () => {
  const app = await NestFactory.createApplicationContext(OperatorModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    const client = app.get<Client>(getTemporalClientToken());
    const connection = client.connection;
    const namespace = 'default';
    await connection.workflowService.listBatchOperations({
      namespace,
      pageSize: 5,
    });
    await connection.workflowService.listWorkerDeployments({
      namespace,
      pageSize: 5,
    });
    await connection.workflowService.describeNamespace({ namespace });
    const { endpoint } = await connection.operatorService.createNexusEndpoint({
      spec: { name: taskQueue, target: { worker: { namespace, taskQueue } } },
    });
    assert.ok(endpoint);
    try {
      const caller = client.nexus.createServiceClient({
        endpoint: taskQueue,
        service: greetings,
      });
      assert.equal(
        await caller.executeOperation('hello', 'Ada', {
          id: randomUUID(),
          scheduleToCloseTimeout: '20s',
        }),
        'Hello, Ada!',
      );
    } finally {
      await connection.operatorService.deleteNexusEndpoint({
        id: endpoint.id,
        version: endpoint.version,
      });
    }
  } finally {
    await app.close();
  }
});
