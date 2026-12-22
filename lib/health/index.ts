import { Injectable, Module } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { TerminusModule, HealthIndicatorService } from '@nestjs/terminus';
import type { Client } from '@temporalio/client';
import { getTemporalClientToken } from '../decorators/inject';
import { getTemporalWorkerToken, type TemporalWorker } from '../worker';
@Injectable()
export class TemporalHealthIndicator {
  constructor(
    private readonly ref: ModuleRef,
    private readonly service: HealthIndicatorService,
  ) {}
  async checkConnection(key: string, name?: string, timeoutMs = 3000) {
    const check = this.service.check(key);
    try {
      const client = this.ref.get<Client>(getTemporalClientToken(name), {
        strict: false,
      });
      await client.connection.withDeadline(Date.now() + timeoutMs, () =>
        client.workflowService.describeNamespace({
          namespace: client.options.namespace,
        }),
      );
      return check.up();
    } catch {
      return check.down({ reason: 'namespace unavailable' });
    }
  }
  async checkWorker(name: string, key = 'worker-' + name, requirePoll = false) {
    const check = this.service.check(key);
    try {
      const pool = this.ref.get<TemporalWorker>(getTemporalWorkerToken(name), {
        strict: false,
      });
      const detail = {
        state: pool.worker?.getState() ?? 'UNAVAILABLE',
        polling: pool.ready,
      };
      return pool.live && (!requirePoll || pool.ready)
        ? check.up(detail)
        : check.down(detail);
    } catch {
      return check.down({ reason: 'worker unavailable' });
    }
  }
}
@Module({
  imports: [TerminusModule],
  providers: [TemporalHealthIndicator],
  exports: [TemporalHealthIndicator],
})
export class TemporalHealthModule {}
