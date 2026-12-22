---
name: nestjs-temporal-client
description: "Inject typed Temporal Workflow clients into NestJS services with @usex/nestjs-temporal. Use for producer modules, workflow IDs, named connections, starts, Signals, Queries and Updates."
---

# Inject a Workflow client

For `@usex/nestjs-temporal` 1.x, inspect the existing root and the Workflow export before wiring the producer. Keep the public Workflow type, queue and ID convention consistent with the deployed Worker. For 1.0.0, use NestJS 11 or 12 and align `@temporalio/client` and `@temporalio/common` at 1.28.0. Keep native Worker imports out of API-only processes.

## Choose the call signature

- Use `TemporalModule.forFeature` for a stable Workflow name, queue and ID policy. Every argument to `start` or `execute` becomes payload, including objects with fields named `taskQueue` or `workflowId`.
- Use `provideWorkflow(Token, 'workflowName')` in `providers` when callers must supply SDK options. Pass `{ workflowId, taskQueue, args }` to each call. Check the actual registration when reviewing code. The class exposes both signatures, and Nest selects the behavior at runtime. Use separate tokens for different bindings.

## Bind the producer

Reuse an existing `TemporalModule.forRoot` or `forRootAsync` for the connection. In a new app, import `TemporalModule.forRoot({ address: 'localhost:7233' })` once at the root. Place this feature in the module that owns the service.

```ts
import { Injectable, Module } from '@nestjs/common';
import { TemporalModule, TemporalWorkflow } from '@usex/nestjs-temporal';

type Order = { id: string; items: number };
type Pack = (order: Order) => Promise<number>;
export abstract class PackOrder extends TemporalWorkflow<Pack> {}

@Injectable()
export class Orders {
  constructor(private readonly pack: PackOrder) {}

  submit(id: string, items: number) {
    return this.pack.start({ id, items });
  }
}

@Module({
  imports: [
    TemporalModule.forFeature([{
      workflow: PackOrder,
      name: 'packOrder',
      taskQueue: 'orders',
      workflowId: ({ id }: Order) => 'pack-' + id,
    }]),
  ],
  providers: [Orders],
  exports: [Orders],
})
export class OrdersModule {}
```

Share the signature as a type when producer and Worker live in separate builds. Keep the class token as a runtime import for constructor injection. Enable decorator metadata or use an explicit `@Inject(PackOrder)`. For a named root, set the feature's `connectionName` to the same name.

## Verify the interaction

- Use `start` for a handle and return its `workflowId` from asynchronous endpoints. Use `execute` when the caller can wait for completion. Choose conflict and reuse policies for duplicate submissions and retries explicitly when the domain needs them.
- Use typed SDK definitions for `signal(id, definition, ...args)`, `query` and `update`. A Signal acknowledges delivery. Use an Update or await the result when the caller needs an outcome. Target a specific run with `getHandle(id, runId)`.
- Test the producer with its token overridden. Check the exact payload. For routing issues compare the actual namespace, queue, exported name and ID on both sides.

[Client registration and handle methods](https://github.com/ali-master/nestjs-temporal/blob/v1.0.0/docs/workflow-client.md)
