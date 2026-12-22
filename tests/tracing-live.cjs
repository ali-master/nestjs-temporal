const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Client, Connection } = require('@temporalio/client');
const { NativeConnection, Worker } = require('@temporalio/worker');
const {
  AsyncLocalStorageContextManager,
} = require('@opentelemetry/context-async-hooks');
const {
  BasicTracerProvider,
  SimpleSpanProcessor,
  InMemorySpanExporter,
} = require('@opentelemetry/sdk-trace-base');
const { Resource } = require('@opentelemetry/resources');
const { TemporalObservability } = require('../dist/observability');

async function run() {
  const address = process.argv[2] ?? '127.0.0.1:7234';
  assert.match(address, /^127\.0\.0\.1:\d+$/);
  const taskQueue = randomUUID();
  const exporter = new InMemorySpanExporter();
  const resource = new Resource({ 'service.name': 'test' });
  const spanProcessor = new SimpleSpanProcessor(exporter);
  const provider = new BasicTracerProvider({
    resource,
    spanProcessors: [spanProcessor],
  });
  provider.register({
    contextManager: new AsyncLocalStorageContextManager().enable(),
  });
  const logs = [];
  const obs = new TemporalObservability({
    tracing: { resource, spanProcessor },
    logger: { log: (record) => logs.push(record) },
  });
  let native, connection;
  try {
    connection = await Connection.connect({ address });
    native = await NativeConnection.connect({ address });
    const client = new Client({ connection, ...obs.client });
    const worker = await Worker.create({
      connection: native,
      taskQueue,
      workflowsPath: require.resolve('../sample/dist/workflows'),
      activities: { greet: async () => obs.correlationId ?? 'missing' },
      ...obs.worker,
    });
    const result = await worker.runUntil(() =>
      obs.withCorrelationId('request-42', () =>
        client.workflow.execute('hello', {
          taskQueue,
          args: ['ignored'],
          workflowId: taskQueue,
          workflowExecutionTimeout: '20s',
        }),
      ),
    );
    await provider.forceFlush();
    const spans = exporter.getFinishedSpans();
    assert.deepEqual(spans.map((s) => s.name).sort(), [
      'RunActivity:greet',
      'RunWorkflow:hello',
      'StartActivity:greet',
      'StartWorkflow:hello',
    ]);
    assert.equal(result, 'request-42');
    assert.equal(logs[0].correlationId, result);
    assert.equal(new Set(spans.map((s) => s.spanContext().traceId)).size, 1);
    assert.equal(logs[0].traceId, spans[0].spanContext().traceId);
    console.log('OpenTelemetry trace and correlation passed');
  } finally {
    await Promise.all([
      native?.close(),
      connection?.close(),
      provider.shutdown(),
    ]);
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
