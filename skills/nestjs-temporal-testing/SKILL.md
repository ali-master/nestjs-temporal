---
name: nestjs-temporal-testing
description: "Test @usex/nestjs-temporal applications with NestJS provider mocks, isolated Activities, time-skipping Temporal servers or history replay. Use to verify payloads, timers, retries and Workflow compatibility."
---

# Choose a Temporal test boundary

Use `@usex/nestjs-temporal/testing`. For 1.0.0 keep `@temporalio/testing` and the Worker SDK peers at 1.28.0. Use the application's existing test runner.

## Test a producer without a server

Register the actual token and service in a small Nest test module. The example uses an `Orders.submit(id, items)` service that starts a `PackOrder` feature with one object. Replace these imports with the application's runtime classes.

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import { TemporalMockService, TemporalTestingModule } from '@usex/nestjs-temporal/testing';
import { Orders, PackOrder } from './orders';

test('submits the order payload', async () => {
  const app = await Test.createTestingModule({
    imports: [TemporalTestingModule.forRoot({ workflows: [PackOrder] })],
    providers: [Orders],
  }).compile();

  try {
    const pack = app.get(TemporalMockService).mockWorkflow(PackOrder).resolve(3);
    const handle = await app.get(Orders).submit('o1', 9);
    assert.deepEqual(pack.starts, [[{ id: 'o1', items: 9 }]]);
    assert.equal(await handle.result(), 3);
  } finally {
    await app.close();
  }
});
```

- For `provideWorkflow` bindings, call `useStartOptions()` on the mock before configuring its result. For a module that owns the token, override that provider before compilation. Avoid bootstrapping live clients in an offline test.
- Configure `reject`, `onQuery`, `onSignal` or `onUpdate` before invoking the producer. Assert the observed arguments and caller behavior. The mock supplies the outcome and cannot prove Worker routing or retry behavior.
- For Activity code that reads SDK context, use `MockActivityEnvironment` with the bound provider method. Verify retry safety by repeating the same business input against a controlled dependency.

## Verify the execution

For durable timers, Signals or retries, run a real Worker in `withTimeSkipping`. Create it with `env.nativeConnection`, the compiled Workflow entry, a unique queue and controlled Activities. Use `worker.runUntil` around the client interaction. To exercise Nest discovery instead, bootstrap the app against `env.address` and close it in `finally` inside the callback.

Start the Workflow and observe a pending state before advancing `env.sleep`. Check both sides of the deadline. Waiting for the final result can automatically advance virtual time, so inspect the earlier state first. The SDK may download a test server binary on first use.

For compatibility, call `await replayFiles({ workflowsPath: require.resolve('./workflows') }, paths)` with nonempty, sanitized history fixtures from the old version. Match production converters and interceptors. Surface replay failures before rolling out changes.

[Mock behavior](https://github.com/ali-master/nestjs-temporal/blob/v1.0.0/docs/mocks.md) · [Replay and virtual time](https://github.com/ali-master/nestjs-temporal/blob/v1.0.0/docs/replay.md)
