# 0.4.0 • Schedules

Import TemporalScheduleModule.register({mode:'create'}) alongside your root. Register the decorated class in providers.

```ts
@TemporalSchedule({id:'report',cron:'0 8 * * *',timezone:'Asia/Tehran',
  workflow:'dailyReport',taskQueue:'reports',policies:{overlap:'SKIP'}})
class DailyReport {}
```

workflow also accepts a registered feature token. Specify args for inputs. Inject TemporalSchedules for handle(id), pause, resume, trigger, backfill and ensure(definition, updateExisting). SDK errors propagate. Manual mode is the default and does no boot writes. Create mode tolerates concurrent identical creates and never replaces an existing schedule. Use one registry per application with a chosen connectionName.

For automatic updates select reconcile and supply withLeadership, an async function that runs and awaits its callback under your deployment's exclusive lease. For a single deployment job use `withLeadership: run => run()`. Do not use that shortcut on replicas. Reconciliation replaces actions, specs and policies but preserves operator pause state. Retired IDs are never deleted automatically.
