import {
  Module,
  SetMetadata,
  type DynamicModule,
  type Abstract,
} from '@nestjs/common';
import { DiscoveryService, DiscoveryModule, ModuleRef } from '@nestjs/core';
import {
  ScheduleAlreadyRunning,
  type Client,
  type ScheduleOptions,
  type ScheduleHandle,
  type Workflow,
} from '@temporalio/client';
import { getTemporalClientToken } from './decorators/inject';
import { nonempty } from './utils/options';
import type { TemporalWorkflow } from './workflow.provider';

export interface ScheduleDefinition {
  id: string;
  workflow: string | Abstract<TemporalWorkflow<Workflow>>;
  taskQueue: string;
  args?: unknown[];
  cron: string;
  timezone?: string;
  policies?: ScheduleOptions['policies'];
}
const key = Symbol('schedule');
export function TemporalSchedule(def: ScheduleDefinition): ClassDecorator {
  return SetMetadata(key, def);
}
export interface ScheduleRegistration {
  connectionName?: string;
  mode?: 'manual' | 'create' | 'reconcile';
  withLeadership?: (run: () => Promise<void>) => Promise<void>;
}
export class TemporalSchedules {
  constructor(
    private readonly client: Client,
    private readonly discovery: DiscoveryService,
    private readonly ref: ModuleRef,
    private readonly options: ScheduleRegistration,
  ) {}
  handle(id: string) {
    return this.client.schedule.getHandle(nonempty(id, 'schedule id'));
  }
  pause(id: string, note?: string) {
    return this.handle(id).pause(note);
  }
  resume(id: string, note?: string) {
    return this.handle(id).unpause(note);
  }
  trigger(id: string, ...args: Parameters<ScheduleHandle['trigger']>) {
    return this.handle(id).trigger(...args);
  }
  backfill(id: string, ...args: Parameters<ScheduleHandle['backfill']>) {
    return this.handle(id).backfill(...args);
  }
  async ensure(d: ScheduleDefinition, update = false) {
    const scheduleId = nonempty(d.id, 'schedule id');
    const workflowType =
      typeof d.workflow === 'string'
        ? d.workflow
        : this.ref.get(d.workflow, { strict: false }).workflowType;
    const desired = {
      spec: {
        cronExpressions: [nonempty(d.cron, 'cron')],
        timezone: d.timezone ?? 'UTC',
      },
      action: {
        type: 'startWorkflow' as const,
        workflowType: nonempty(workflowType, 'workflow'),
        taskQueue: nonempty(d.taskQueue, 'task queue'),
        args: d.args ?? [],
      },
      policies: d.policies,
    };
    try {
      return await this.client.schedule.create({ scheduleId, ...desired });
    } catch (e) {
      if (!(e instanceof ScheduleAlreadyRunning)) throw e;
      const handle = this.handle(scheduleId);
      if (update)
        await handle.update((old) => ({ ...desired, state: old.state }));
      return handle;
    }
  }
  async onApplicationBootstrap() {
    const { mode, withLeadership } = this.options;
    if (!mode || mode === 'manual') return;
    if (mode === 'reconcile' && !withLeadership)
      throw new Error('Schedule reconciliation requires withLeadership');
    const run = async () => {
      const defs = new Map<string, ScheduleDefinition>();
      for (const p of this.discovery.getProviders()) {
        if (!p.metatype || p.isAlias) continue;
        const d: ScheduleDefinition = Reflect.getMetadata(key, p.metatype);
        if (!d) continue;
        if (defs.has(d.id)) throw new Error('Duplicate schedule ' + d.id);
        defs.set(d.id, d);
      }
      for (const def of defs.values())
        await this.ensure(def, mode === 'reconcile');
    };
    return withLeadership ? withLeadership(run) : run();
  }
}
@Module({})
export class TemporalScheduleModule {
  static register(options: ScheduleRegistration = {}): DynamicModule {
    return {
      module: TemporalScheduleModule,
      imports: [DiscoveryModule],
      providers: [
        {
          provide: TemporalSchedules,
          inject: [
            getTemporalClientToken(options.connectionName),
            DiscoveryService,
            ModuleRef,
          ],
          useFactory: (
            client: Client | null,
            d: DiscoveryService,
            r: ModuleRef,
          ) => {
            if (!client) throw new Error('Schedules require a client');
            return new TemporalSchedules(client, d, r, options);
          },
        },
      ],
      exports: [TemporalSchedules],
    };
  }
}
