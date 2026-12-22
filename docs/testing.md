# Verification and troubleshooting

## Compile the quick start

For a standalone check, use a CommonJS package with TypeScript, @types/node and the [required peers](modules.md#exports-and-installation). Install `@usex/nestjs-temporal` and put the five [README files](../README.md) under `src/`. The following `tsconfig.json` matches the sample's module layout.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "rootDir": "src",
    "outDir": "dist",
    "types": ["node"],
    "strict": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true
  },
  "include": ["src/**/*.ts"]
}
```

With a local server listening on port 7233, run `npx tsc -p tsconfig.json` followed by `node dist/main.js`. Look for `Hello, Ada!`. The workflow entry must be present at `dist/workflows.js`. In an existing ESM application, resolve its absolute path with `fileURLToPath(new URL('./workflows.js', import.meta.url))` from `node:url`.

## Reproduce the checks

See [Contributing](../CONTRIBUTING.md) for the complete sequence and [coverage](coverage.md) for results. Use npm ci in a fresh checkout. Build the public package before compiling consumers. Core and sample tsconfigs enable strict typing and check library declarations. The separate GraphQL fixture uses its own compiler settings and lockfile.

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | Library build, tests and self-referencing sample types |
| `npm run lint` | Library, tests, scripts, adapters and GraphQL |
| `npm test` | Vitest options, Nest registrations, lifecycle, TypeScript bundling, replay, SDK mocks, time skipping and drain |
| `npm run bundle` | Compiled entry and static bundle boundary checks |
| `npm run smoke:full` and `npm run smoke:lite` | Operational checks plus the compiled hello client and worker |
| `npm run test:full` and `npm run test:lite` | Real SDK operations, typed results, retries, cancellation and schedules |
| `npm run test:features` and `npm run test:features -- localhost:7233` | Encrypted messages, per-attempt providers, dynamic health probes, metrics and schedules on Lite and Full |
| `node tests/tracing-live.cjs` after building the sample | Four spans share a trace and the Activity logger receives the same correlation ID. Pass `127.0.0.1:7233` for Full. |
| [PostgreSQL integration](adapters.md#verify-against-postgresql) | Rollback, duplicate delivery, concurrency and acknowledgement recovery |
| `npm run test:operator` | Explicit local administrator sample |
| `npm run test:transports` and `npm run test:graphql` | Real requests from independent producer and worker processes |
| `npm run test:standalone` | Separate API and worker processes under SIGINT on ephemeral ports |
| `npm run test:pack` | Tarball allowlist, local links, declarations, isolated client, generated contracts, ESM named imports and README execution on localhost:7233 |
| `npm run test:cloud` | Explicit read-only check, skipped without test configuration |

The SDK time-skipping tests use a separate server per test. The timer test waits for a successful status query before advancing the server clock. The drain test starts an activity, begins application shutdown, then releases the activity and checks its completion in history. Vitest excludes temporary consumer directories by selecting top-level spec files. Live examples use random IDs and queues with bounded execution timeouts. Avoid shared production queues.

## Regression history

`tests/fixtures/hello.json` contains eleven real events from the first local CLI run of hello on Server 1.33.0 before the timer patch. Inputs and outputs are synthetic Ada greetings. Machine and process identifiers in identities and sticky queue names were replaced. No credentials were used. Preserve this capture when updating the workflow. Use `temporal workflow show --workflow-id ID --output json` on a dedicated test namespace for new cases. Inspect payloads, headers, memo, failures, IDs and identities before saving anything. Replay each fixture with `Worker.runReplayHistory` against the compiled workflow entry. Replay does not execute activities or instantiate Nest.

The production check builds an inline-source-map bundle from the compiled advanced entry, rejects Nest and native module references, writes it to `sample/dist/bundle.js` and runs that artifact in live workers. This string check complements runtime execution and replay. It cannot prove arbitrary user code is deterministic.

## Troubleshooting

- If SDK types fail with TS2344 on `EventEmitter<[never]>`, SDK 1.28.0 and @types/node 26.6.12 disagreed in the worker declaration under TypeScript 7.1.2. The tested compiler baseline is @types/node 22.20.8, including for Node 24 and 26 runtimes. The isolated consumer compiled without skipping library checks.
- If the native bridge initializes twice, inspect `npm ls @temporalio/core-bridge @temporalio/worker`. Align all Temporal packages exactly and avoid linking two independent installs into one worker process.
- If decorators are unresolved, use legacy TypeScript decorators, emitted metadata and reflect-metadata. Load the Nest core before optional transports. For GraphQL 14 use the compatible TypeScript 6 fixture. GraphQL 13 on Nest 11 resolves a legacy Playground plugin with an Apollo 4 peer warning. No dependency overrides are required for the tested Apollo 5 mutations. Playground itself was not tested.
- If no worker picks up a workflow, check the exact namespace, queue, exported function name and compiled path. Activity-only workers cannot process workflow tasks. Rebuild stale bundles. Readiness is an instantaneous poll observation.
- If a test server download fails, verify platform support and network access. The SDK environment supports a supplied executable. A failed download is a test failure.
- If a process hangs, await the SDK run loop through `app.close()` and release caller-owned connections after draining. Set grace and force budgets for non-cooperative activities. Never solve a blocked worker with a library process exit.
- If a Compose stack stalls, inspect `docker compose ps -a` and the relevant service logs. Confirm port availability and Docker resources. Use the documented overrides without deleting data.
