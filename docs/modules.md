# Modules and connections

## Exports and installation

Run `npm install @usex/nestjs-temporal` in your NestJS application. To test changes from source, follow the [local installation procedure](../CONTRIBUTING.md). Keep all Temporal SDK dependencies on 1.28.0 throughout the process.

| Entry | Exports and peers |
| --- | --- |
| `@usex/nestjs-temporal` | `TemporalModule` with root methods, `TemporalWorkflow`, `provideWorkflow`, `Client`, `Connection`, `InjectTemporalClient`, `InjectTemporalConnection`, `getTemporalClientToken`, `getTemporalConnectionToken`, types `TemporalOptions`, `AsyncOptions`, `OptionsFactory` and `Resource`. Requires Nest common/core 11 or 12, reflect-metadata 0.2, RxJS 7.8 and both @temporalio/client and @temporalio/common. |
| `@usex/nestjs-temporal/worker` | `TemporalModule` extends the client module with worker methods. Also exports `TemporalWorker`, `TemporalWorkerOptions`, `Activities`, `Activity`, `ActivityScope`, `InjectTemporalWorker` and `getTemporalWorkerToken`. Install @temporalio/worker, @temporalio/workflow and @temporalio/activity. Install @temporalio/common if importing it directly. |
| `@usex/nestjs-temporal/testing` | Re-exports `MockActivityEnvironment` and `TestWorkflowEnvironment`. Install @temporalio/testing and the worker peers as development dependencies. |

Import the module from the worker entry only in processes that need workers. The root entry does not import worker code or the native bridge. Use [forFeature](workflow-client.md) for module-local producer defaults. See the [extension table](api.md#optional-entry-points) for additional subpaths. Import the worker registration into the module consuming its status token. Roots export application-wide client tokens. Register activity providers in the owning Nest module.

## Inject one workflow

Use an abstract class as a Nest token and register the factory in the module that owns the producer. Keep the token free of additional methods. Nest injects the factory result by class identity. The class itself is never constructed.

```ts
import { Injectable, Module } from '@nestjs/common';
import { TemporalWorkflow, provideWorkflow } from '@usex/nestjs-temporal';
import type { Hello } from './contracts';

export abstract class HelloWorkflow extends TemporalWorkflow<Hello> {}

@Injectable()
export class Greeter {
  constructor(private readonly hello: HelloWorkflow) {}

  run(workflowId: string, name: string) {
    return this.hello.execute({ taskQueue: 'greetings', workflowId, args: [name] });
  }
}

@Module({
  providers: [provideWorkflow(HelloWorkflow, 'hello', 'east'), Greeter],
  exports: [Greeter],
})
export class GreetingsModule {}
```

Here `Hello` is the pure function signature from the [quick start](../README.md). The second argument is the exact name exported from the workflow entry point. The optional third argument selects a named root, here `TemporalModule.forRoot({ name: 'east' })`. Omit it for the default client. Use distinct tokens for distinct bindings in one module. Export the token from its owner only when another module needs to inject it directly.

The factory delegates to SDK start and execute with the supplied options. Workflow IDs and queues remain explicit. Use the [typed handle helpers](workflow-client.md) for signals, queries and updates or the injected Client for raw APIs. In tests replace the token via `Test.createTestingModule({ imports: [GreetingsModule] }).overrideProvider(HelloWorkflow).useValue({ execute: async () => 'ok' }).compile()`. This override needs no server or worker. See `tests/workflow-provider.spec.ts`.

## Configuration

```ts
TemporalModule.forRoot({ address: 'localhost:7233', namespace: 'default' })
TemporalModule.forRootAsync({
  name: 'reports',
  imports: [SettingsModule],
  inject: [Settings],
  useFactory: (s: Settings) => ({
    host: s.host, port: s.port, namespace: s.namespace,
    metadata: { region: 'west' },
    connectionOptions: { connectTimeout: '5s' },
    client: { identity: 'reports-api' },
  }),
})
TemporalModule.registerWorkerAsync({
  name: 'reports-worker',
  connectionName: 'reports',
  imports: [SettingsModule],
  inject: [Settings],
  useFactory: (s: Settings) => ({
    taskQueue: s.queue,
    workflowsPath: require.resolve('./workflows'),
    shutdownGraceTime: '20s',
    shutdownForceTime: '45s',
  }),
})
```

Here `SettingsModule` exports the application's `Settings` provider. Both async methods also accept `useClass` or `useExisting` implementing `createTemporalOptions()` with a synchronous or promised result. Choose one strategy. Put names on the registration itself. If repeated by the factory, they must match. The worker's `connectionName` selects a root. Worker names and root names are independent and default to `default`. Reject blank names and duplicate tokens.

Inject `@InjectTemporalClient('reports') client: Client` to call `client.workflow.start<typeof report>('report', options)`. Native handles, conflict errors, update handles, cancellation and result types pass through unchanged. `@InjectTemporalConnection('reports')` exposes the client connection. Use the token functions for `app.get` or test overrides. With `client: false` both client providers resolve to null. Omit producer dependencies in that module.

| Setting | Resolution |
| --- | --- |
| `address` | A bare hostname or host with decimal port. Use `[::1]:7233` for IPv6. Schemes, paths and credentials in addresses are invalid. |
| `host` and `port` | Alternative to address. Raw IPv6 hosts get brackets. Port requires host and an integer from 1 through 65535. Never combine with address. |
| Neither | SDK defaults for these versions are localhost, port 7233, namespace `default`. No library fallback or environment lookup. |
| `namespace` | Root default for client and workers. A worker can override it. Connect matching clients explicitly for other namespaces. |
| `tls`, `apiKey`, `metadata` | Shared options. Nested connection-specific properties take precedence. Only metadata keys merge. TLS objects, callbacks, buffers and arrays are passed through. TLS defaults off without authentication. API keys imply TLS. Explicit false with a key is rejected. |
| `connectionOptions` | Client gRPC options including credentials, channel arguments, interceptors, key callback and timeout. Combining authorization metadata with an API key, or credentials with TLS or a key, is invalid. The SDK's default connect timeout is 10 seconds. Supplying interceptors replaces the SDK defaults, so include `makeGrpcRetryInterceptor(defaultGrpcRetryOptions())` when retaining gRPC retries. |
| `client` | ClientOptions excluding connection and namespace. Pass dataConverter, interceptors or plugins here. Disabling the client also rules out client-specific connection settings. |
| `nativeConnectionOptions` | Worker-specific TLS, metadata, API key string, keepAlive, proxy, compression and other NativeConnectionOptions. Do not copy client-only gRPC settings here. |
| Other worker options | Forwarded to Worker.create, including dataConverter, interceptors, tuner, sinks, retry-related workflow settings and deployment options. Preserve valid zero and false values. |

## Ownership and health

The root creates a lazy Connection, so application creation alone does not establish connectivity. Use `await connection.ensureConnected()` before declaring the producer ready. For bounded RPCs use `connection.withDeadline(Date.now() + 5000, fn)`. Set business timeouts on workflow and activity starts separately.

Pass a client Connection in root `connection` or a NativeConnection in worker `connection` to borrow it. A supplied instance replaces endpoint construction for that resource. Do not combine it with its corresponding connection options. A factory in either slot transfers ownership, must return a fresh resource and should enforce its own deadline. Share one borrowed instance if multiple workers need the same native channel. Release borrowed resources after all contexts close.

Bootstrap creates workers sequentially, observes entry into RUNNING and leaves polling in the background. Startup failure rolls back the pools and owned connections. The lifecycle coordinator stops workers in reverse order before closing client channels. The same worker start and stop promises are reused. Shutdown during creation waits for the pending operation. Bound external factories and SDK shutdown in production. A hung user factory cannot be aborted by Nest.

Read `@InjectTemporalWorker(name) pool: TemporalWorker`. `live` reports loop state. `ready` is a snapshot of an outstanding workflow or activity poll. Busy pools may report false and Nexus-only workers lack that signal. Pair it with `pool.worker?.getStatus()`, recent successful tasks and server-side poller checks. `pool.error` retains a run failure. Do not expose it on public endpoints. A failed pool is not automatically restarted.

Always await `app.close()`. Nest 12 logs destroy-hook rejections and may resolve close. Operators needing programmatic failure detection can await `pool.stop()` first, then close the app in a finally block. Keep activity dependencies available until drain completes. Explicitly drain before closing databases if their own destroy hooks could run earlier. Install SDK runtime options once in the application before creating any native connections. The standalone sample disables SDK shutdown signals and hands process signals to Nest. The library installs no process handlers.
