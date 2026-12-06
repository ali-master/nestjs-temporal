# API reference

Start with the [five-file example](../README.md) for a running application. This page lists the package's public exports. The [configuration guide](modules.md) covers defaults, validation, ownership and lifecycle in detail.

## Client entry point

Import from `@usex/nestjs-temporal`. This entry point works in a producer with no worker package installed.

| Export | Purpose |
| --- | --- |
| `TemporalModule.forRoot(options?)` | Register one application-wide configuration. The default name is `default`. A second root needs its own name. |
| `TemporalModule.forRootAsync(options)` | Resolve the configuration with Nest imports and a factory, class or existing provider. Specify the name outside the factory. |
| `Client` and `Connection` | Official SDK classes. The module provides the instances under named tokens. Use the decorators or token helpers below. |
| `@InjectTemporalClient(name?)` | Inject the SDK client. Use `client.workflow`, `client.schedule`, `client.activity`, `client.taskQueue` or `client.nexus` directly. |
| `@InjectTemporalConnection(name?)` | Inject the client gRPC connection for `ensureConnected()`, deadlines or authorized raw service calls. |
| `getTemporalClientToken(name?)` and `getTemporalConnectionToken(name?)` | Look up or override the same providers in a Nest application context or testing module. |
| `TemporalWorkflow<T>` | Abstract class for a typed, module-local workflow token. `T` is an async function signature, for example `(name: string) => Promise<string>`. |
| `provideWorkflow(token, workflowType, connectionName?)` | Create a Nest factory provider for that token. Register it in `providers`. The name must match the workflow entry point's export exactly. A disabled client cannot supply this provider. |

### Choosing a workflow call

| Need | Use | Return value |
| --- | --- | --- |
| Wait for a typed result | `this.hello.execute(options)` | Promise of the workflow result |
| Interact with a running execution | `this.hello.start(options)` | Promise of the native `WorkflowHandleWithStartDetails<T>` |
| Reconnect later | `client.workflow.getHandle(id, runId)` | An SDK handle pinned to that run. Omit the run ID for the current execution. |
| Start with a signal or update, or list executions | `client.workflow` | The corresponding native SDK result |

Both provider methods accept the SDK's `WorkflowStartOptions<T>`. Supply a workflow ID, task queue and the typed argument tuple when required. Nest does not choose a queue, generate an ID or translate SDK errors. Use a stable business ID when a request might be retried.

### Configuration types

| Type | Fields and rules |
| --- | --- |
| `TemporalOptions` | `name`, `namespace`, `address` or `host` with optional `port`, `tls`, `apiKey`, `metadata`, `connection`, `connectionOptions` and `client`. Use `client: false` to disable producer resources. Both client tokens then resolve to null. |
| `AsyncOptions<T>` | Optional `name` and `imports` plus exactly one strategy. `useFactory` can receive an `inject` list. `useClass` constructs a provider. `useExisting` uses an exported provider token. |
| `OptionsFactory<T>` | Implement `createTemporalOptions(): T` or return a promise of `T`. |
| `Resource<T>` | An instance is borrowed. A sync or async zero-argument factory transfers ownership of its result to the module. |

See [configuration examples](modules.md#configuration) for precedence and [Cloud credentials](operations.md#cloud-and-credentials) for TLS.

## Worker entry point

Import from `@usex/nestjs-temporal/worker` in the process that polls Temporal. Its `TemporalModule` includes the root methods above.

| Export | Purpose |
| --- | --- |
| `TemporalModule.registerWorker(options)` | Register one worker pool. Give every additional pool a distinct `name`. The task queue does not identify a Nest provider. |
| `TemporalModule.registerWorkerAsync(options)` | Supply `AsyncOptions<TemporalWorkerOptions>` with an optional static `connectionName`. The factory can resolve queue names, bundle paths and tuning settings. |
| `TemporalWorkerOptions` | Standard SDK worker settings plus a registration `name`, root `connectionName`, `connection` resource or `nativeConnectionOptions`. Set `taskQueue`. Choose `workflowsPath` or `workflowBundle`. Omit both for activity-only or Nexus-only pools. |
| `@Activities(scope?)` | Mark a singleton class for discovery. Register it in Nest `providers`. Unscoped classes match only the default worker. |
| `ActivityScope` | Optional `worker` and `taskQueue` selectors. Both must match when present. Queue selectors alone can match pools in different namespaces. |
| `@Activity(name?)` | Expose a prototype method using its method name or an explicit wire name. Aliases are deduplicated. Duplicate names on one worker fail at bootstrap. |
| `@InjectTemporalWorker(name?)` | Inject the managed pool into a provider in the importing module. |
| `getTemporalWorkerToken(name?)` | Resolve or override the same worker registration by name. |
| `TemporalWorker` | Managed pool with the lifecycle and diagnostic members below. |

### Pool lifecycle

| Member | Meaning |
| --- | --- |
| `worker` | Underlying SDK worker once created. It is unavailable during construction. |
| `live` | The loop is in RUNNING state and has no recorded failure. |
| `ready` | An outstanding workflow or activity poll was observed at the instant of the check. Saturated pools can report false. Nexus-only pools need a separate check. |
| `error` | Original run-loop error, if one occurred. Keep error details out of public health responses. |
| `start()` | Called at Nest bootstrap. Repeated starts share the startup promise. A stopped pool cannot restart. |
| `stop()` | Initiate shutdown, await the run loop and close the owned native connection. Repeated calls share the same promise. |

Let Nest manage normal startup and call `await app.close()` at shutdown. For explicit drain ordering, see [ownership and health](modules.md#ownership-and-health).

## Testing and metadata

Import `MockActivityEnvironment` and `TestWorkflowEnvironment` from `@usex/nestjs-temporal/testing`. They are the official SDK fixtures. Install `@temporalio/testing@1.28.0` and matching worker peers before importing this subpath.

- Use `new MockActivityEnvironment().run(fn, ...args)` for a single activity. Bind methods to the instance if they use injected services.
- Use `TestWorkflowEnvironment.createTimeSkipping()` for timers. Borrow `env.connection` and `env.nativeConnection` in Nest, then close Nest before `env.teardown()`.
- For a producer unit test, [replace the workflow provider](modules.md#inject-one-workflow) without starting Temporal.

The `@usex/nestjs-temporal/package.json` export exposes package metadata. Avoid imports from internal `dist` paths.
