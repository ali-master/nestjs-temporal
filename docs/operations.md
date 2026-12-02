# Operations

## Cloud and credentials

Use the namespace and endpoint shown by the Cloud console for the test tenant. Include the port and use the exact namespace identifier, including any account suffix. Provide a key authorized for that namespace or the corresponding client certificate and key. Construct options in the application, as in `sample/src/cloud.ts`.

```ts
TemporalModule.forRoot({
  address: settings.endpoint,
  namespace: settings.namespace,
  tls: true,
  apiKey: settings.key,
})
TemporalModule.forRoot({
  name: 'mtls',
  address: settings.endpoint,
  namespace: settings.namespace,
  tls: { clientCertPair: { crt: settings.certBytes, key: settings.keyBytes } },
})
```

Store secrets outside source control. Load bytes or keys using your application's secret provider before injection. A per-call key callback is supported by client connectionOptions. NativeConnection uses a string and supports `setApiKey` on the instance. Keep the instance externally when managing rotation. Never print raw options, headers, certificate bytes, workflow histories, task tokens or arbitrary exception details. Configure SDK log filtering in the host too.

Cloud execution uses the same Client and Worker. Account management uses [@temporalio/cloud](https://typescript.temporal.io/api/namespaces/cloud) and its CloudOperationsConnection and CloudOperationsClient with a management API credential and role for the requested resource. A namespace execution key does not establish account administration rights. No management calls, provisioning, tenant changes or paid operations run in this project.

`npm run test:cloud` is a separate, read-only describeNamespace check. Supply TEST_TEMPORAL_ADDRESS, TEST_TEMPORAL_NAMESPACE and TEST_TEMPORAL_API_KEY through a trusted test runner only. It reports skipped without them. Never supply production credentials. Neither the library nor CI reads these test variables.

## Visibility and administrative access

`client.workflow.list({ query })` accepts a visibility query string. Use the official `defineSearchAttributeKey('OrderRef', 'KEYWORD')` and `typedSearchAttributes: [{ key, value }]` for indexed data and `description.typedSearchAttributes.get(key)` when reading. Query strings are not statically checked. The scenario only interpolates a generated UUID. Allowlist fields and validate values before constructing queries. Visibility is eventually consistent. Memo and static summary/details are displayed metadata. Keep sensitive data out of them.

For history use `handle.fetchHistory()`. Pin an original run using `client.workflow.getHandle(id, firstExecutionRunId)`. A generic handle can follow newer runs. Running workflow conflicts and closed ID reuse are separate policies. See the tested examples for FAIL, USE_EXISTING and REJECT_DUPLICATE. Cancellation is cooperative. Termination stops the workflow without running its compensation logic.

Use the client connection's workflowService and operatorService for authorized raw requests. Supply the namespace explicitly. `npm run test:operator` is a separate local administrator demo. It reads namespace, batch and deployment listings, registers a unique Nexus endpoint, invokes a service through `client.nexus.createServiceClient` and deletes the exact version in finally. It requires endpoint CRUD and listing permissions. Run only on a disposable local stack. Batch job creation can affect many workflows. It is intentionally outside these checks.

## Schedules

Use `client.schedule.create` and a ScheduleHandle for individually managed schedules. The example creates an hourly schedule paused, changes to a calendar at noon UTC, resumes, triggers, verifies a result, backfills a day, pauses and deletes it. A UTC time zone avoids daylight-saving surprises. SKIP avoids overlapping scheduled actions. Catch-up controls missed windows after downtime. Backfill requests retroactive actions explicitly. Choose idempotent handlers before replaying a range. Schedule specs also support cron expressions. Legacy workflow `cronSchedule` does not expose a manageable schedule.

## Queue tuning and rollout

Start with SDK defaults and monitor schedule-to-start latency, slots, heap and downstream saturation. Tune `maxConcurrentActivityTaskExecutions` and `maxConcurrentWorkflowTaskExecutions` independently. Consider an SDK tuner instead of fixed slot counts. Configure `workflowTaskPollerBehavior` or `activityTaskPollerBehavior` carefully and avoid mixing equivalent legacy settings. Pollers fetch tasks, slots execute them. Sticky caching saves replay work and costs memory. `maxCachedWorkflows: 0` disables caching.

`maxActivitiesPerSecond` limits an individual worker. `maxTaskQueueActivitiesPerSecond` requests a server-side queue limit. Use consistent values across workers. Neither is a global limit across namespaces. Use `workerDeploymentOptions` on a compatible server for versioned deployments, with a deployment name, build ID and explicit default versioning behavior. Legacy buildId/useVersioning settings are deprecated. Replay first, canary a compatible version, inspect failures and drain old workers only when existing executions can progress. Worker versioning APIs are evolving. No live traffic shift was tested.

## Telemetry and conversion

`sample/src/observability.ts` attaches a payload metadata codec, client start interceptor, activity inbound interceptor and worker configuration plugin. In-process counters verify each path. The codec is a format marker and provides no encryption. Configure matching `dataConverter` values on all participants. Use `payloadCodecs` for wire transformations, `payloadConverterPath` for payload types and `failureConverterPath` for errors. Plan backwards decoding before rotating keys or formats. Ensure deterministic converters and workflow interceptors are included in production bundles.

Propagate allowlisted correlation metadata through client start headers, workflow inbound/outbound interceptors and activity inbound headers. Signal and update paths need corresponding hooks. gRPC connection metadata is a different layer. Use replay-aware workflow logs and sinks and activity `Context.current().log`. Use low-cardinality labels, avoid workflow IDs as metric labels and avoid logging arguments. Install `Runtime.install` once before creating native connections to configure the process logger and SDK metrics. A server scrape does not include SDK counters.

For traces follow the [official TypeScript observability guide](https://docs.temporal.io/develop/typescript/observability) and [instrumentation example](https://github.com/temporalio/samples-typescript/tree/main/interceptors-opentelemetry). Keep optional OpenTelemetry dependencies in the application, register its propagator and exporter before instrumented imports, install client and activity interceptors, add workflow interceptor modules when bundling, then flush the exporter after drain. Legacy `enableSDKTracing` is ignored. No external collector was used.
