# 0.9.0 • Compensation

Import saga from /workflow. Before scheduling a side effect, register its idempotent undo operation so timeouts after partial success are covered.

```ts
return saga(async defer => {
  defer(() => jobs.release(orderId))
  await jobs.reserve(orderId)
  return jobs.charge(orderId)
})
```

If the body fails or is cancelled, compensation runs sequentially in reverse order in a non-cancellable scope. Give Activities finite timeouts. Successful compensation rethrows the original cause. Failures are collected with the original error first. Catch AggregateError at the Workflow boundary and translate it to an SDK ApplicationFailure when you want a terminal Workflow failure. Use deterministic operations only. Worker shutdown or Workflow termination cannot guarantee compensation.
