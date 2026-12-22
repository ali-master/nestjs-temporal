---
name: nestjs-temporal-schedules
description: "Define and reconcile Temporal Schedules in NestJS with @usex/nestjs-temporal. Use for recurring Workflow starts, timezone and overlap policies, leadership, pause, resume and backfill."
---

# Define a Temporal Schedule

Use the root `@usex/nestjs-temporal` entry point. Identify the target connection, namespace, stable schedule ID, Workflow name, arguments, task queue and desired timezone. Distinguish the schedule ID from individual Workflow execution IDs.

## Describe the action

Register the decorated class as a Nest provider alongside a schedule registry. This example starts a report at 08:00 UTC and skips overlapping runs. The application supplies the Temporal client root.

```ts
import { Module } from '@nestjs/common';
import { TemporalSchedule, TemporalScheduleModule } from '@usex/nestjs-temporal';

@TemporalSchedule({
  id: 'daily-report',
  workflow: 'dailyReport',
  taskQueue: 'reports',
  cron: '0 8 * * *',
  timezone: 'UTC',
  policies: { overlap: 'SKIP' },
})
export class DailyReport {}

@Module({
  imports: [TemporalScheduleModule.register({ mode: 'manual' })],
  providers: [DailyReport],
})
export class ReportsModule {}
```

Use `args` for Workflow inputs. A registered Workflow feature token can replace the exported name. Use one registry per application and set `connectionName` when targeting a named root. Ensure a Worker polls the action's queue.

## Choose who owns changes

| Mode | Boot behavior | Use when |
| --- | --- | --- |
| `manual` (default) | Performs no schedule writes | An operator or separate job manages schedules |
| `create` | Creates missing IDs and leaves existing definitions intact | New schedules should appear at startup |
| `reconcile` | Replaces action, spec and policies while preserving operator pause state | The deployment owns updates under exclusive leadership |

For `reconcile`, supply `withLeadership` that acquires an exclusive lease, awaits the callback and releases the lease even on failure. Running the callback directly is appropriate only for a guaranteed single writer. Removing a decorator does not delete a schedule.

## Check the result

Inject `TemporalSchedules` and inspect `await schedules.handle('daily-report').describe()` in the intended namespace. Check the next execution time, overlap policy and pause state. For an explicit create use `ensure(definition)`. Pass `true` as the second argument only for an intentional update.

A trigger or backfill starts real work. Verify the time range and duplicate handling before an authorized run. Test updates in an isolated namespace with an existing paused schedule and assert it stays paused.

[Schedule registration and control](https://github.com/ali-master/nestjs-temporal/blob/v1.0.0/docs/schedules.md)
