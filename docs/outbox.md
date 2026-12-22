# 0.9.0 • PostgreSQL outbox

Create the table once using outboxSchema from /outbox in your migration. Use one table per namespace and reserve a unique business ID space. Add a partial index on (due, workflow_id) for pending and claimed rows at scale. Construct TemporalOutbox with a committed pool query adapter and an injected Temporal Client. Register it with a Nest factory provider.

```ts
await prisma.$transaction(async tx => {
  const order = await tx.order.create({data})
  await outbox.enqueue(prismaQuery(tx), 'order', {
    workflowId: 'order-' + order.id, taskQueue: 'orders', args: [order.id],
  })
})
```

Pass a workflow name or an injected workflow instance. The first argument must use the active transaction. Only JSON arguments round trip. Store identifiers instead of sensitive payloads. Outbox rows are outside the Temporal payload codec.

In a separate process await `outbox.run(signal,{pollMs:500,leaseMs:60000,maxAttempts:8,retryMs:1000,onResult})`. Abort to stop polling and await the active attempt. Supervise the process for database failures. dispatchOne() atomically claims one item using SKIP LOCKED and a lease, then starts the Workflow outside the transaction. It returns idle, stale, delivered, pending or dead. A successful start means accepted, not finished. Start failures retry with exponential delay capped at an hour. Query dead rows, fix the cause and call retryDead(id).

Delivery is at least once. A crash can cause another start attempt. The dispatcher treats a matching already-started execution as delivered. ID reuse protection is limited by server retention. Keep the primary key and enforce idempotency in business operations too. Never share these IDs with unrelated producers.
