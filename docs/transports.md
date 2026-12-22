# 0.8.0 • Transport adapters

Import workflowRoute from /transports. Bind parse, authorize and start in a provider with access to the injected workflow. Parse untrusted payloads with a schema, authorize against a verified identity and generate a stable workflowId from the authorized tenant and business key.

```ts
const route = workflowRoute({
  parse: (raw) => schema.parse(raw),
  authorize: (order, req: RequestContext) => req.tenant === order.tenant,
  start: (order) => orders.start(order),
})
```

Register route.express or route.fastify as a POST handler for a 202 response. Use route.graphql as a mutation resolver with an input argument, or return route.rpc(payload, context) in a Nest MessagePattern handler. Map exceptions with your transport's error middleware. Only the workflowId is returned. Calls to start must not wait for the full execution.
