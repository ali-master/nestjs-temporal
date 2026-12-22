---
name: nestjs-temporal-worker
description: "Build or debug NestJS Temporal Workers, deterministic Workflows and injected Activities with @usex/nestjs-temporal/worker. Use for task queue routing, provider discovery, retries and Workflow bundling."
---

# Run Workflows and NestJS Activities

Use the `@usex/nestjs-temporal/worker` entry point in the Worker process. For version 1.0.0 align the client, common, worker, workflow and activity SDK packages at 1.28.0. Identify the producer's namespace, Workflow name and task queue first.

## Keep the execution boundary explicit

Put orchestration in `workflows.ts`. Use SDK timers, `condition`, handlers and typed Activity proxies. Keep Nest, environment reads, database access and network calls in the host or Activity. Import Activity signatures with `import type`. Avoid barrel files that pull runtime providers into the bundle.

```ts
import { proxyActivities } from '@temporalio/workflow';
import type { Packing } from './activities';

const { boxesFor } = proxyActivities<Packing>({
  startToCloseTimeout: '10 seconds',
  retry: { maximumAttempts: 3 },
});

export async function packOrder(order: { id: string; items: number }) {
  return boxesFor(order.items);
}
```

Implement `activities.ts` as a Nest provider. The injected value here is the number of items per box.

```ts
import { Inject, Injectable } from '@nestjs/common';
import { Activities, Activity } from '@usex/nestjs-temporal/worker';

@Injectable()
@Activities({ worker: 'packing' })
export class Packing {
  constructor(@Inject('BOX_CAPACITY') private readonly capacity: number) {}

  @Activity()
  async boxesFor(items: number) {
    return Math.ceil(items / this.capacity);
  }
}
```

## Register the pool

In the owning Nest module import `TemporalModule` from `/worker` and register `Packing` and `{ provide: 'BOX_CAPACITY', useValue: 4 }` as providers. Use one root for this connection. For a standalone Worker without a client set `client: false` on that root.

```ts
import { TemporalModule } from '@usex/nestjs-temporal/worker';

export const pool = TemporalModule.registerWorker({
  name: 'packing',
  taskQueue: 'orders',
  workflowsPath: require.resolve('./workflows'),
});
```

Add `pool` to the module's `imports`. This example resolves the compiled CommonJS entry beside the module. In ESM resolve `./workflows.js` relative to `import.meta.url`. For a prebuilt bundle supply `workflowBundle` instead of `workflowsPath`.

## Diagnose and test

- If no Worker picks up the task, compare namespace and queue. If an Activity is missing, check its wire name, decorator, Nest provider and pool selector. Unscoped groups select the default Worker. A queue selector alone can match pools across namespaces.
- Decorate prototype methods. Use singletons by default. Per-attempt DI needs both `@Activities({ scope: 'request' })` and `@Injectable({ scope: Scope.REQUEST })`. No incoming HTTP request is implied.
- Protect external writes with durable idempotency keys that survive retries. When changing the command sequence, check replay compatibility against existing histories.
- Run the example through a test Worker. Nine items should yield three boxes. Close the Nest application to drain the Worker.

[Activity discovery and replay compatibility](https://github.com/ali-master/nestjs-temporal/blob/v1.0.0/docs/workflows.md)
