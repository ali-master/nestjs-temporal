# 0.6.0 • Observability

Install prom-client 15, @opentelemetry/api 1.9 and @temporalio/interceptors-opentelemetry 1.28.0 plus Worker peers. Import TemporalObservabilityModule.forRoot({metrics:true, logger:true, tracing:{resource, spanProcessor}}) from /observability. Supply the resource and span processor from your OpenTelemetry setup. Omit tracing to run without the experimental SDK plugin. Register a Node tracer provider, context manager and W3C trace and baggage propagators before boot.

Inject TemporalObservability in forRootAsync and registerWorkerAsync. Return `{ client: obs.client }` and `{ ...obs.worker, taskQueue: 'orders', workflowsPath }` respectively. Append plugins and activity interceptors if you also configure your own. The SDK plugin adds client, Workflow and Activity spans. Use matching plugins during prebundling and replay. The application owns the tracer and flushes it on shutdown.

Use `obs.withCorrelationId(requestId, () => orders.start(input))` to set W3C baggage. Use opaque IDs without secrets. Set logger to a Nest LoggerService for structured attempt outcomes. Serve `await obs.registry.metrics()` with obs.registry.contentType at a protected metrics endpoint. Each registry records Activity durations and attempts labeled by Activity type, result and whether this was a retry. Keep Activity names low cardinality.

For a local trace without an external collector, use the in-memory exporter from the OpenTelemetry 1.30.1 test dependencies. Initialize the provider once per process.

```ts
import { Resource } from '@opentelemetry/resources';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { BasicTracerProvider, InMemorySpanExporter, SimpleSpanProcessor } from '@opentelemetry/sdk-trace-base';

const resource = new Resource({ 'service.name': 'orders' });
const exporter = new InMemorySpanExporter();
const spanProcessor = new SimpleSpanProcessor(exporter);
const provider = new BasicTracerProvider({ resource, spanProcessors: [spanProcessor] });
provider.register({ contextManager: new AsyncLocalStorageContextManager().enable() });
const telemetry = TemporalObservabilityModule.forRoot({
  metrics: true, logger: true, tracing: { resource, spanProcessor },
});
```

Import telemetry in your Nest module. Spread both sets of options as described above. Keep the Worker plugin order intact so the Activity logger runs inside the active span. Without tracing the metrics interceptor is registered directly. After closing the app, call `await provider.shutdown()`. Use a bounded exporter for production. Run `node tests/tracing-live.cjs` after building the sample to check propagation on Lite.
