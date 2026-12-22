# Developer guide

[Quick start](../README.md) · [API reference](api.md) · [Workflow recipes](recipes.md) · [Verification matrix](coverage.md)

The [version guide](releases.md) maps every feature to its tests and includes the migration from 0.1.0. Check the [entry points](api.md#optional-entry-points) before installing optional dependencies.

## Choose your starting point

| Task | Guide |
| --- | --- |
| Add a typed workflow to an existing service | [Inject one workflow](modules.md#inject-one-workflow) |
| Use an async factory, named client or existing connection | [Modules and connections](modules.md#configuration) |
| Register activity providers and target the right queue | [Activities and discovery](workflows.md#providers-and-boundaries) |
| Split the API and worker, or run the transport examples | [Local development](local.md#samples-and-adapters) |
| Signal, query, update, compensate or cancel an execution | [Workflow recipes](recipes.md) |
| Prepare a production bundle and evolve a workflow | [Deterministic entry points](workflows.md#deterministic-entry-points) |
| Deploy with mTLS or an API key | [Cloud and credentials](operations.md#cloud-and-credentials) |
| Set schedules, inspect history or tune worker pools | [Operations](operations.md) |
| Monitor runtime health and drain workers | [Lifecycle](modules.md#ownership-and-health) and [telemetry](operations.md#telemetry-and-conversion) |
| Run tests or investigate a failed replay | [Verification and troubleshooting](testing.md) |
| Centralize defaults and route by tenant | [Workflow features](workflow-client.md) and [tenant routing](tenants.md) |
| Validate, retry and isolate Activity attempts | [Pipeline](pipeline.md), [policies](policies.md), [context](context.md) and [scopes](scoped.md) |
| Schedule workflows and manage Workers | [Schedules](schedules.md), [pools](pools.md), [events](events.md) and [deployments](deployments.md) |
| Probe a service and inspect attempts | [Health](health.md) and [observability](observability.md) |
| Generate, bundle, mock and replay | [CLI](tooling.md), [schematics](schematics.md), [mocks](mocks.md) and [replay](replay.md) |
| Expose an API or report external progress | [Transports](transports.md), [Nexus](nexus.md), [completion](completion.md) and [visibility](attributes.md) |
| Coordinate database writes and compensation | [Outbox](outbox.md), [adapters](adapters.md), [sagas](saga.md) and [encryption](encryption.md) |
| Work on the package | [Contributing](../CONTRIBUTING.md) and [visual identity](brand.md) |

## Where code runs

```mermaid
flowchart LR
  P["Nest producer"] -->|"client.workflow.start or execute"| S["Temporal Service"]
  W["Nest worker"] -->|"Poll via NativeConnection"| S
  W --> F["Isolated workflow"]
  W --> A["Activity provider"]
  A --> E["Database or external API"]
```

The producer submits a workflow name, arguments, ID and task queue through the SDK client. Temporal persists the execution history. A worker polls for tasks, runs workflow code in an isolated runtime and executes activities through Nest providers.

A combined application hosts both roles. Separate deployments use the same namespace, workflow names and task queues. The producer does not need the native worker package. Each Nest application context owns its registrations, while SDK runtime configuration is process-wide.

## First local run

From a source checkout with Docker running, use `npm ci`, `npm run lite:up` and `npm run smoke:lite`. Expect `Hello, Ada!`. Open the [Lite UI](http://127.0.0.1:8234) to see the run. Stop the stack with `npm run lite:down`. The [Full stack](local.md) adds PostgreSQL, schema migrations, admin tools and Prometheus.
