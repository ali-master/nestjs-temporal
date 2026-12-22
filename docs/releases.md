# Version guide

Each milestone below corresponds to a source revision. A source version does not imply publication to npm. Use the [local tarball](../CONTRIBUTING.md) to try the checkout. The tests named below live under `tests/`. Run `npm run typecheck` and `npm test` from the revision you want to check.

## 0.2.0

- [Typed clients](workflow-client.md) add feature registrations, workflow ID factories, default options and typed operations on running executions. Keep `provideWorkflow` for explicit SDK options.
- [Activity context](context.md) exposes the current attempt, cancellation, progress and identifiers through injection.

Checks in `workflow-client.spec.ts`, `workflow-provider.spec.ts` and `context.spec.ts` cover client bindings, handle operations and concurrent attempts.

## 0.3.0

- [Activity execution](pipeline.md) applies Nest guards, interceptors, pipes and exception filters to discovered methods. Use `@NonRetryable()` for domain errors that should end the attempt series.
- [Activity policies](policies.md) carry retry and timeout options into the Workflow bundle. Regenerate the contract before rebuilding a Worker.

Checks in `pipeline.spec.ts` and `policies.spec.ts` exercise method ordering, error mapping and the workflow-side proxy.

## 0.4.0

- [Schedules](schedules.md) support explicit creation, controlled reconciliation, pause, resume, backfill and manual triggers. Automatic changes require an explicit mode.
- [Lifecycle events](events.md) report startup, run-loop failures and shutdown.

Checks in `schedules.spec.ts` and `events.spec.ts` cover registration and shutdown. Test leadership with your deployment's own lease implementation.

## 0.5.0

- [Nest testing module](mocks.md) supplies workflow doubles, activity handlers, signal and query inspection and matchers.
- [Replay and virtual time](replay.md) support history checks in CI and deterministic timer tests.

Checks in `mocks.spec.ts`, `replay.spec.ts` and `temporal.spec.ts` cover the offline and SDK-backed paths.

## 0.6.0

- [Terminus](health.md) separates namespace availability, Worker liveness and outstanding polls.
- [Observability](observability.md) adds an OpenTelemetry plugin, correlation IDs, Nest logging and Prometheus metrics.

Checks in `health.spec.ts` and `observability.spec.ts` exercise probes, attempt metrics and instrumentation. Configure your own trace exporter.

## 0.7.0

- [Build tooling](tooling.md) includes `nest-temporal contracts`, `policies`, `bundle` and `replay`.
- [Nest schematics](schematics.md) generate a feature module and a deterministic workflow entry.

Checks in `tooling.spec.ts` and `schematics.spec.ts` cover generated files and build behavior. Keep the generated token in the producer and ship the workflow implementation to the Worker.

## 0.8.0

- [Tenant routing](tenants.md), [request-scoped providers](scoped.md) and [dynamic pools](pools.md) separate connection selection, attempt lifetime and Worker lifetime.
- [Nexus handlers](nexus.md) and [Worker deployments](deployments.md) connect providers to service operations and explicit deployment controls.
- [Async Activity completion](completion.md), [typed search attributes](attributes.md) and [transport adapters](transports.md) support external callbacks, visibility and authenticated producers.

Each linked guide has a matching `<guide>.spec.ts` file. Use a staging namespace to check deployment permissions, routing and client compatibility before ramping traffic.

## 0.9.0

- [Transactional outbox](outbox.md) and [SQL adapters](adapters.md) support PostgreSQL, Prisma, TypeORM and Drizzle. Plan the table migration and supervise the dispatcher separately.
- [Payload encryption](encryption.md) supports key rotation. Retain the old keys for replay.
- [Saga compensation](saga.md) runs idempotent undo actions in reverse order when a body fails.

Checks in `outbox.spec.ts`, `adapters.spec.ts`, `encryption.spec.ts` and `saga.spec.ts` cover dispatch, bindings, invalid ciphertext and compensation failures. See the [database test](adapters.md#verify-against-postgresql) for real transactions.

## 1.0.0

Use the [public API](api.md) and [verification commands](testing.md). The live feature test exercises encrypted messages, request isolation, typed workflow interactions, Worker health, metrics and schedule state on both local stacks. The package test compiles a separate producer without the Worker SDK and runs the README example.

### Upgrade from 0.1.0

1. Keep the existing root, `provideWorkflow` registrations and explicit start options. Align `@temporalio/client` and `@temporalio/common` at 1.28.0. Install [optional peers](api.md#optional-entry-points) only for the imports you use.
2. To migrate a producer, replace its factory registration with `forFeature` and pass business arguments to `start` and `execute`. Objects containing `workflowId` and `taskQueue` stay inside the payload. Keep workflow names, IDs, queues and namespaces stable across deployments.
3. Keep singleton Activities by default. Opt into request scope explicitly. Worker listeners run independently of resource cleanup. Use a Nest lifecycle hook for awaited cleanup.
4. Replay representative histories with the same converter and interceptors before rolling out a bundle. Validate health probes and graceful shutdown. Exercise a rollback while the previous bundle and keys remain available.
5. Turn on schedule reconciliation only with a single writer. Treat outbox migrations, deployment promotion and key retirement as separate operator decisions. See [production operations](operations.md) and [verification limits](coverage.md).
