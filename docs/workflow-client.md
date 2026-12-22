# 0.2.0 • Workflow clients

Declare a class token and import its feature in a module that has access to a Temporal root.

```ts
abstract class Order extends TemporalWorkflow<(id: number) => Promise<string>> {}
TemporalModule.forFeature([{
  workflow: Order, name: 'order', taskQueue: 'orders',
  workflowId: (id: number) => 'order-' + id,
  workflowExecutionTimeout: '1h',
  defaults: { workflowIdConflictPolicy: 'USE_EXISTING' },
}])
```

Inject Order by class and call `order.start(42)` for a handle or `order.execute(42)` for the result. Use connectionName for named roots. A single argument with both workflowId and taskQueue is an explicit SDK options object that replaces defaults. Wrap a payload with those fields in explicit options. The original provideWorkflow API accepts explicit options.

Use `getHandle(id, runId?)` to target a specific run. Shortcuts target the current execution by ID. They include result, describe, cancel, terminate(id, reason?), query(id, definition, ...args), signal(id, definition, ...args) and update(id, definition, ...args). Prefer SDK definitions to strings for argument and result checking. signalWithStart takes SDK options. startUpdateWithStart takes an update definition, complete start options with workflowIdConflictPolicy and update options with args. It returns an accepted update handle. Await handle.result() to observe completion.
