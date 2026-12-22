# Capability and verification matrix

## 1.0.0 local verification

Use [the version guide](releases.md) for per-feature tests and [the verification commands](testing.md#reproduce-the-checks) to repeat the checks. The results below describe the local source build with Temporal TypeScript SDK 1.28.0.

| Area | Result |
| --- | --- |
| Compatibility | Type checking and 74 Vitest tests on Node 22.23.2, 24.24.0 and 26.13.0 with Nest 11.2.14 and 12.7.4. The tests include real Zod and Nest DTO validation. |
| Full and Lite | Each passed smoke, nine SDK scenarios, an operator test and an encrypted feature test. The feature test runs concurrent Activities in different request contexts, probes a dynamic pool, checks Prometheus metrics, sends typed messages and preserves a paused schedule through reconciliation. |
| Tracing | An in-memory exporter recorded client, workflow, scheduling and activity spans under one trace. The Activity log matched its correlation ID and trace ID on both stacks. |
| Producers | Three transport checks, two standalone shutdown tests and two GraphQL tests on Lite. |
| PostgreSQL | Prisma, TypeORM and Drizzle verified rollback, repeated enqueue and two concurrent dispatchers. A separate node-postgres run against a live Lite Worker verified recovery after a lost database acknowledgement. |
| Package | The installed CLI generated contracts for a fresh consumer. The client and namespace health module loaded without the Worker SDK. The README example ran on Full. |

These are local results. Remote CI, Temporal Cloud, production traffic ramping, multi-replica lease infrastructure and an external telemetry collector were outside these runs. Validate your own access controls, retention windows and replay histories before deployment.

## Historical baseline for 0.1.0

The checks below ran on December 22, 2026 on macOS arm64 with Docker Desktop. The package under test was `@usex/nestjs-temporal@0.1.0`. Use the [test commands](testing.md#reproduce-the-checks) to reproduce them.

## Tested combinations

| Component | Exact versions or result |
| --- | --- |
| Runtime | Node 22.23.2, 24.24.0 and 26.13.0 with Nest common/core/testing 11.2.14 and 12.7.4. The original six clean installs each passed 42 Vitest, 3 transport, 2 standalone shutdown and 2 GraphQL tests. After adding workflow injection, the 45-test Vitest suite passed on Node 22 with Nest 11 and Node 26 with Nest 12. |
| Build | npm 11.20.0 on the primary Node 26 host, TypeScript 7.1.2, @types/node 22.20.8, Vitest 5.1.2, RxJS 7.8.2, reflect-metadata 0.2.2 |
| Temporal | @temporalio/client, common, activity, workflow, worker, testing and core-bridge 1.28.0. nexus-rpc 0.0.3 |
| Transport | Nest adapters at their matching core versions. Nest GraphQL, Apollo and Mercurius adapters 13.4.5 on Nest 11 and 14.2.2 on Nest 12. GraphQL 16.15.0, Apollo Server 5.5.5, Mercurius 16.14.3, Fastify 5.12.10, TypeScript 6.0.3 |
| Infrastructure | Docker Engine 29.10.2, Compose 5.8.1. Server and admin-tools 1.33.0, UI 2.61.0, CLI 1.11.0, PostgreSQL 16.11-alpine, Prometheus 3.5.1 |
| Local stack results | Each passed one compiled smoke workflow, nine scenario tests and one explicit operator test. Verified concurrent stacks and restart with the same volumes. |
| External checks | The Cloud namespace check was skipped without credentials. The results above come from local runs. Hosted CI could not start the jobs. |

## Evidence

“Both” means live Full and Lite. Files listed without a directory are in `sample/src`. All rows distinguish API access from deployment evidence. See [testing](testing.md) for commands.

| Capability | Nest integration and native entry | Example or test | Deployment and result |
| --- | --- | --- | --- |
| Roots, async configuration and named tokens | TemporalModule, Client, Connection | tests/module.spec.ts, scenarios.ts | Unit and both. Isolated contexts, borrowing, ownership and missing names passed |
| Workflow injection | TemporalWorkflow and provideWorkflow | service.ts, tests/workflow-provider.spec.ts | Three additional DI tests cover named client forwarding, provider overrides, argument and result types, disabled clients and invalid names. Compiled hello and transport calls passed on Lite |
| Activity registration | Activities, Activity, Worker.create activities | orders.ts, tests/module.spec.ts | Unit and both. Provider factories, inheritance, aliases, duplicates, explicit names, scopes and plain maps passed |
| Lifecycle | TemporalWorker, Worker.run, shutdown and getStatus | tests/module.spec.ts, tests/temporal.spec.ts | Mocked failure, rollback, stop-during-start and timeout rejection. Live drain and successful exit. No induced native process crash |
| Deterministic entry and history | workflowsPath, workflowBundle, patched, Worker.runReplayHistory | workflows.ts, bundle.ts, tests/fixtures/hello.json | Source bundle, compiled bundle, replay and both passed |
| Execution and visibility | Client.workflow start, execute, getHandle, result, describe, fetchHistory and list | service.ts, scenarios.ts | Both passed. Includes ID reuse and conflict rejection, memo, static summary and typed search attributes. Execution timeout configured. Workflow retry policy documented only |
| Messaging | Query, signal, validator, update handle, signalWithStart, executeUpdateWithStart and allHandlersFinished | messages.ts, advanced.ts, scenarios.ts | Both passed. Timeout via SDK time skipping. No concurrent stress test of handlers |
| Activities | Local and regular proxies, ApplicationFailure, retry, CancellationScope, heartbeat, Client.activity.complete | orders.ts, tracking and delegated in advanced.ts | Both passed plus mock heartbeat and cancellation. Persistence of external task tokens is application-owned |
| Composition | executeChild, getExternalWorkflowHandle, sleep, continueAsNew, saga compensation | advanced.ts, scenarios.ts | Both passed. Verified original and final run statuses separately |
| Schedules | Client.schedule.create, update, unpause, trigger, backfill, pause, describe and delete | schedule.ts | Both passed with calendar, interval, UTC, overlap and catch-up settings. Legacy cron documented only |
| Pools and tuning | Named worker pools, taskQueue, namespace, heartbeat throttling | scenarios.ts, [operations](operations.md) | Both passed with three workers across two namespaces. Slot tuning, sticky cache performance, autoscaling and queue throttling not load-tested |
| Administration | Connection.workflowService and operatorService | operator.ts, scripts/init.sh, scripts/health.mjs | Local admin on both. Namespace and attribute checks, batch and deployment list passed. No batch mutations, rollout, rollback or destructive namespace changes |
| Conversion and plugins | dataConverter.payloadCodecs, client and activity interceptors, WorkerPlugin | observability.ts and scenarios.ts | Both passed with a metadata marker and counters. Plugin API experimental. Custom failure converters and end-to-end header propagation documented only |
| Observability | SDK status, server health, Prometheus | scripts/health.mjs, [operations](operations.md) | Both UI and gRPC checks passed. Full scrape confirmed. External traces, collector and SDK exporter untested |
| Nexus and standalone activities | WorkerOptions.nexusServices, client.nexus.createServiceClient, client.activity.execute | operator.ts, scenarios.ts | Both passed including endpoint cleanup. Standalone Nexus operations and standalone activities are experimental. Activity operator commands and Nexus callbacks untested |
| Deployment APIs | workerDeploymentOptions and listWorkerDeployments | operator.ts and [operations](operations.md) | List verified on both. Versioning API evolving. No live versioned rollout. Legacy buildId/useVersioning deprecated |
| Authentication | TLS, mTLS and key options, CloudOperationsClient as separate SDK | cloud.ts, scripts/cloud.mjs | Configuration only. No Cloud, certificate handshake, management or rotation test |
| Adapters | Transport-independent SDK injection | http.ts, transports.ts, sample/graphql/app.test.ts | Real HTTP, TCP and GraphQL to a standalone worker on Lite. Two additional Ctrl+C checks verify zero exit codes for the standalone API and worker. No GraphQL Playground verification |
| Package | Root, worker and testing subpaths | scripts/pack.mjs and tests/temporal.spec.ts | Isolated npm package consumer, client without worker, ESM named import, strict compilation and README result tested. The isolated consumer also compiled and loaded the testing exports |

## Primary references

Reviewed the [Temporal overview](https://temporal.io/), [TypeScript developer guide](https://docs.temporal.io/develop/typescript), [API reference](https://typescript.temporal.io/), [SDK source and Node support](https://github.com/temporalio/sdk-typescript), [TypeScript examples](https://github.com/temporalio/samples-typescript) and [server operations](https://github.com/temporalio/temporal-server-operations). Used the installed 1.28.0 declarations for the distinct client and native connection types, poll status, experimental APIs, schedule results and supported options.

The [Nest MCP module](https://github.com/nestjs/mcp), [Nest queue integrations](https://github.com/nestjs/bull) and [dynamic modules guide](https://docs.nestjs.com/fundamentals/dynamic-modules) informed registration and provider discovery. Workflow entry points stay ordinary SDK functions. See [operations](operations.md) for Cloud and observability references.
