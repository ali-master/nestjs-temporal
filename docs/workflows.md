# Workflows and activities

## Deterministic entry points

`sample/src/workflows.ts` exports the ordinary async function `hello`. The producer injects a typed HelloWorkflow token bound to the stable name hello. Both sides use signatures from contracts.ts. Only the worker module registers the concrete activity providers. `sample/src/advanced.ts` exports the full scenario entry. The bundler follows runtime imports, so activity contracts use `import type`. Keep Nest, Node I/O, environment reads, HTTP, cryptographic randomness and storage outside that graph. Use SDK timers, workflow logging, sinks, deterministic IDs and activity proxies inside it.

The compiled CommonJS sample resolves `require.resolve('./workflows')` next to the executable. In ESM resolve a file URL relative to `import.meta.url`. Choose either `workflowsPath` or `workflowBundle: { codePath }`. For deployment build `sample/dist/bundle.js` with `npm run bundle` and ship the exact bundle with compatible workers. Configure workflow interceptor modules and custom converter paths at bundle time. An activity-only pool needs neither source. A Nexus service may also run on its own.

Keep commands compatible with old histories. The original captured hello execution went directly to the activity. The current function gates a new timer with `patched('hello-delay-v1')`. Old histories replay the old sequence, new executions record the marker. Finish migrating outstanding histories before deprecating the patch using the SDK's patch lifecycle. Replay retained histories before rollout.

## Providers and boundaries

Decorate a registered singleton with `@Activities()` and individual prototype methods with `@Activity()` or `@Activity('reserve')`. The latter is the wire name even if the TypeScript method is called `hold`. A factory returning a decorated instance works. Discovery ignores provider aliases and binds each method once. Inheritance keeps decorated base methods. Redeclare the decorator on overrides. Avoid static methods, symbol keys and arrow fields.

An unscoped group matches the default worker. `@Activities({ worker: 'orders' })` selects a pool. `@Activities({ taskQueue: 'billing' })` selects every pool on that queue, including other namespaces with the same queue name. Set both selectors to narrow it. Plain `activities: { normalize }` maps are per worker. Duplicate names on one pool fail, independent pools may reuse names. For [per-attempt state](scoped.md), explicitly select request scope on the Activity group and the Nest class. Default discovery rejects request-scoped trees and transient providers. Pass explicit values over the workflow boundary. A request-scoped factory without a discoverable class cannot be discovered before a request exists. Use a singleton factory.

Activities may run more than once. Give each side effect a durable business key, use a unique constraint or downstream idempotency key and make compensation safe even when the first reply was lost. The demo uses sets only inside one process. Its first reservation fails after recording the key, the retry succeeds and a non-retryable decline invokes non-cancellable release. A production order needs durable records for both operations. Local activities have different scheduling and heartbeat limits. Reserve them for short work.

Use `Context.current()` inside an activity for attempt, logging, cancellation, progress and task token. Heartbeat regularly, resume from `info.heartbeatDetails` and use cancellable I/O with `cancellationSignal`. The tracking workflow waits for cancellation acknowledgement. For external completion, persist a task token securely before throwing `CompleteAsyncError`. A trusted service calls `client.activity.heartbeat` and `complete` or `fail`. The example uses an in-memory handoff only. Never log the token.

## Orchestration examples

| Function in advanced.ts | Behavior |
| --- | --- |
| `order` | Local normalization and remote activities on a separate queue. Three attempts with an initial retry interval and explicit non-retryable failures. |
| `approval` | Status query, signal, validated decision update, timeout and waiting for unfinished handlers. Clients demonstrate Signal-With-Start, Update-With-Start and update handles. |
| `notify` | Signals an existing execution via an external workflow handle. |
| `fanout` | Starts children in parallel and joins their results. Bound fan-out in large workloads. |
| `pages` | Uses a timer and Continue-As-New. Follow the result chain or pin a handle to the first run ID to inspect the transition. |
| `tracking` and `delegated` | Heartbeat-driven cancellation and asynchronous completion. |

Do not retry a whole workflow automatically for a single transient activity error. Set start-to-close and schedule-to-close budgets intentionally. Use non-retryable ApplicationFailure types for business failures and workflow retry policies only when starting the entire workflow again is safe.
