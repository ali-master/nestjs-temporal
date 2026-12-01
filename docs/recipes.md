# Workflow recipes

The examples use the injected SDK client and the same Nest worker registrations as the [quick start](../README.md). Run the repository scenarios with `npm run lite:up` followed by `npm run test:lite`. They compile a production bundle, create unique queues and verify nine scenarios. Use `npm run lite:down` when finished.

## Start now and wait later

Use `execute()` when the caller can wait. Use `start()` to return an ID to an HTTP caller before the workflow finishes. In the README's `Greeter`, a method can return both identifiers.

```ts
async submit(name: string) {
  const handle = await this.hello.start({
    workflowId: randomUUID(),
    taskQueue: 'greetings',
    args: [name],
    workflowExecutionTimeout: '30s',
  });
  return { workflowId: handle.workflowId, runId: handle.firstExecutionRunId };
}
```

Save the identifiers with the authorized caller's record. Retrieve an execution from a later request with `client.workflow.getHandle(workflowId, runId)`. Call `describe()` for status, `result()` to wait or `fetchHistory()` for diagnostics. A new random ID is appropriate for independent greetings. For orders, choose a stable ID and an explicit conflict and reuse policy.

## Approve a pending request

The workflow in `sample/src/advanced.ts` exposes the definitions from `sample/src/messages.ts`. Run these calls in a client process against a worker polling the same queue with the advanced entry point.

```ts
import { randomUUID } from 'node:crypto';
import type { Client } from '@usex/nestjs-temporal';
import { decide, status } from './messages';

export async function review(client: Client, taskQueue: string) {
  const handle = await client.workflow.start('approval', {
    workflowId: randomUUID(),
    taskQueue,
    args: [60_000],
    workflowExecutionTimeout: '2m',
  });
  const state = await handle.query(status);
  if (state !== 'pending') return state;

  const update = await handle.startUpdate(decide, {
    args: ['approved'],
    waitForStage: 'ACCEPTED',
  });
  return update.result();
}
```

A query reads state. Another caller can decide before your update arrives, so the workflow validator checks the current state again. An accepted update has passed validation. Its handler can still fail, which is why the caller awaits `update.result()`.

| Intent | Call | Semantics |
| --- | --- | --- |
| Read progress | `handle.query(status)` | Read-only request |
| Approve without waiting for the handler result | `await handle.signal(approve)` | The workflow processes the signal asynchronously |
| Wait for the decision | `handle.executeUpdate(decide, { args: ['rejected'] })` | Validated update with a result |
| Deliver a signal even when the execution might not exist | `client.workflow.signalWithStart(...)` | Start if necessary and deliver the signal in one service call |
| Update an existing or new execution | `client.workflow.executeUpdateWithStart(...)` | Pass a fresh `WithStartWorkflowOperation` and explicit conflict policy |

Use one decision path per pending request. In the sample, a timeout produces `expired`. The workflow waits for `allHandlersFinished` before returning. See `sample/src/scenarios.ts` for both with-start calls and a signal sent from an external workflow handle.

## Retry and compensate an order

The `order` workflow uses a local activity for normalization. Remote activities run on the workflow queue name with `-activities` appended. The worker named `orders` discovers `@Activities({ worker: 'orders' })` and exposes `hold` under the wire name `reserve`.

1. Reserve under a stable key. The demo deliberately fails the first attempt after saving the reservation.
2. Retry the same key. The sample limits attempts to three.
3. Charge the order. A decline is a non-retryable application failure.
4. On failure, run `release` in a non-cancellable scope and propagate the failure.

The demo uses in-memory sets. Persist idempotency records and make release safe to repeat across process restarts. A timed-out attempt may already have changed the external system.

## Cancel a long activity

Call `await handle.cancel()`, then await the outcome separately. The `tracking` workflow uses `WAIT_CANCELLATION_COMPLETED`. Its activity reads `Context.current().info.heartbeatDetails`, sends progress heartbeats and uses cancellable sleep. Pass the activity's `cancellationSignal` to compatible I/O libraries.

Use `terminate()` only when deliberately stopping the execution without workflow cleanup. For a handoff to another service, the `delegated` example saves a task token, throws `CompleteAsyncError` and finishes with `client.activity.complete(token, result)`. Treat the token as a secret and persist the handoff before leaving the activity.

## Find a runnable example

The following paths are relative to the source checkout. Every row below is exercised by `npm run test:lite` and `npm run test:full`.

| Job | Source | Check |
| --- | --- | --- |
| Route to two namespaces and search executions | `sample/src/scenarios.ts` | Same workflow ID in two namespaces, distinct results, indexed `OrderRef` and memo |
| Run child workflows in parallel | `fanout` in `sample/src/advanced.ts` | Joined results preserve input order |
| Start a new run to bound history | `pages` in `sample/src/advanced.ts` | The first run continued as new and the result chain completed |
| Change scheduled processing | `sample/src/schedule.ts` | Create, update, unpause, trigger, backfill, pause and delete |
| Inspect interception and payload conversion | `sample/src/observability.ts` | Start, activity, codec and plugin counters advance |
| Start an activity directly | `client.activity.execute` in `sample/src/scenarios.ts` | A standalone greeting returns without a workflow |

Standalone activities are experimental in SDK 1.28.0. Nexus needs an endpoint. Run `npm run test:operator -- localhost:7234` separately for the [local administration example](operations.md#visibility-and-administrative-access).
