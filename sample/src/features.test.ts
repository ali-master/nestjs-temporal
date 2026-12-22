import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Injectable, Scope, Module, UseGuards } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  TemporalWorkflow,
  TemporalScheduleModule,
  TemporalSchedules,
} from '@usex/nestjs-temporal';
import {
  Activity,
  Activities,
  TemporalModule,
  TemporalActivityContext,
  TemporalWorkerManagerModule,
  TemporalWorkerManager,
} from '@usex/nestjs-temporal/worker';
import { EncryptedPayloadCodec } from '@usex/nestjs-temporal/encryption';
import { TemporalObservability } from '@usex/nestjs-temporal/observability';
import {
  TemporalHealthModule,
  TemporalHealthIndicator,
} from '@usex/nestjs-temporal/health';
import { approve, decide, status } from './messages';
import type { approval } from './advanced';
const address = process.argv[2] ?? 'localhost:7234';
if (!/^(localhost|127\.0\.0\.1):\d+$/.test(address))
  throw Error('Local test only');
const taskQueue = 'features-' + randomUUID();
const dataConverter = {
  payloadCodecs: [
    new EncryptedPayloadCodec({
      activeKey: 'ephemeral',
      keys: new Map([['ephemeral', randomBytes(32)]]),
    }),
  ],
};
const metrics = new TemporalObservability({ metrics: true });
abstract class Approval extends TemporalWorkflow<typeof approval> {}
abstract class Hello extends TemporalWorkflow<
  (name: string) => Promise<string>
> {}
@Injectable({ scope: Scope.REQUEST })
@Activities({ worker: 'pool', scope: 'request' })
class Greetings {
  private invoked = false;
  constructor(private ctx: TemporalActivityContext) {}
  @Activity()
  @UseGuards({ canActivate: (ctx) => ctx.getType<string>() === 'temporal' })
  async greet(name: string) {
    assert.equal(this.invoked, false);
    this.invoked = true;
    return name + ' ' + this.ctx.workflowId;
  }
}
@Module({
  imports: [
    TemporalModule.forRoot({ address, client: { dataConverter } }),
    TemporalModule.forFeature([
      {
        workflow: Hello,
        name: 'hello',
        taskQueue,
        workflowId: (name: string) => taskQueue + name,
        workflowExecutionTimeout: '30s',
      },
      {
        workflow: Approval,
        name: 'approval',
        taskQueue,
        workflowId: () => randomUUID(),
        workflowExecutionTimeout: '30s',
      },
    ]),
    TemporalWorkerManagerModule,
    TemporalScheduleModule.register(),
    TemporalHealthModule,
  ],
  providers: [Greetings],
})
class FeatureModule {}
test(
  'scoped activities, encrypted messages and dynamic pools',
  { timeout: 60000 },
  async () => {
    const app = await NestFactory.createApplicationContext(FeatureModule, {
      logger: false,
      abortOnError: false,
    });
    const manager = app.get(TemporalWorkerManager);
    try {
      assert.equal(
        (await app.get(TemporalHealthIndicator).checkConnection('rpc')).rpc
          .status,
        'up',
      );
      await manager.start({
        name: 'pool',
        taskQueue,
        workflowsPath: require.resolve('./advanced'),
        dataConverter,
        ...metrics.worker,
      });
      const health = app.get(TemporalHealthIndicator);
      assert.equal(
        (await health.checkWorker('pool', 'dynamic')).dynamic.status,
        'up',
      );
      const hello = app.get(Hello),
        approval = app.get(Approval);
      const results = await Promise.all(
        ['A', 'B'].map((name) => hello.execute(name)),
      );
      assert.deepEqual(results, [
        'A ' + taskQueue + 'A',
        'B ' + taskQueue + 'B',
      ]);
      assert.match(
        await metrics.registry.metrics(),
        /temporal_activity_attempts_total\{[^}]*\} 2/,
      );
      const h = await approval.start();
      assert.equal(await approval.query(h.workflowId, status), 'pending');
      assert.equal(
        await approval.update(h.workflowId, decide, 'approved'),
        'approved',
      );
      assert.equal(await approval.result(h.workflowId), 'approved');
      const opts = {
        taskQueue,
        workflowExecutionTimeout: '30s' as const,
        workflowId: randomUUID(),
        args: [] as [],
      };
      const signaled = await approval.signalWithStart({
        ...opts,
        signal: approve,
      });
      assert.equal(await signaled.result(), 'approved');
      const update = await approval.startUpdateWithStart(
        decide,
        {
          ...opts,
          workflowId: randomUUID(),
          workflowIdConflictPolicy: 'USE_EXISTING',
        },
        { args: ['rejected'] },
      );
      assert.equal(await update.result(), 'rejected');
      const schedules = app.get(TemporalSchedules);
      const def = {
        id: randomUUID(),
        taskQueue,
        workflow: 'hello',
        args: ['schedule'],
        cron: '0 8 * * *',
      };
      const schedule = await schedules.ensure(def);
      try {
        await schedules.pause(def.id);
        await schedules.ensure({ ...def, cron: '0 9 * * *' }, true);
        assert.equal((await schedule.describe()).state.paused, true);
      } finally {
        await schedule.delete();
      }
      await manager.stop('pool');
      assert.equal(
        (await health.checkWorker('pool', 'dynamic')).dynamic.status,
        'down',
      );
      assert.deepEqual(manager.list(), []);
    } finally {
      await app.close();
    }
  },
);
