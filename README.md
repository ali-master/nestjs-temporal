<h1 align="center">
  <img src="assets/logo.svg" width="104" height="104" alt="Fold"><br>
  @usex/nestjs-temporal
</h1>

<p align="center">Inject typed workflows into NestJS and run Temporal activities with your own providers.</p>

<p align="center">
  <a href="docs/README.md">Guide</a> ·
  <a href="docs/api.md">API</a> ·
  <a href="docs/recipes.md">Recipes</a> ·
  <a href="docs/testing.md">Testing</a> ·
  <a href="#agent-skills">Agent skills</a> ·
  <a href="docs/releases.md">Version guide</a>
</p>

## Install

```sh
npm install @usex/nestjs-temporal
```

To try the integration from source, [run the sample](#run-the-sample) or [install a local build](CONTRIBUTING.md).

Use **NestJS 11 or 12** with **Node.js 22.14+, 24 or 26**. Keep Temporal SDK packages aligned at **1.28.0**. An API process uses the client and common SDK packages. For the APIs in this 1.0.0 checkout, use the [local build](CONTRIBUTING.md) if the registry version is older. For the combined example, install the worker peers too.

```sh
npm install \
  @temporalio/client@1.28.0 \
  @temporalio/common@1.28.0 \
  @temporalio/worker@1.28.0 \
  @temporalio/workflow@1.28.0 \
  @temporalio/activity@1.28.0
```

## Agent skills

Install the five optional [agent skills](https://skills.sh/docs) from your application directory. Choose your coding agent when prompted.

```sh
npx skills add ali-master/nestjs-temporal --skill 'nestjs-temporal-*'
```

| Skill | Use it to |
| --- | --- |
| `nestjs-temporal-client` | Inject a typed Workflow client and choose how to pass start options. |
| `nestjs-temporal-worker` | Register Activity providers, route tasks and keep Workflows deterministic. |
| `nestjs-temporal-testing` | Mock producers, test timers and replay existing histories. |
| `nestjs-temporal-schedules` | Configure recurring Workflows and reconcile schedules safely. |
| `nestjs-temporal-health` | Separate Worker liveness from namespace readiness with Terminus. |

To install one skill, replace the wildcard with its name. For example, to install only the testing skill for Codex, run

```sh
npx skills add ali-master/nestjs-temporal --skill nestjs-temporal-testing --agent codex
```

For local development, run `npx skills add ./skills --skill 'nestjs-temporal-*'` from this repository's root.

## Start a workflow

**1. Inject the workflow.** Register its exported name once. Nest resolves `HelloWorkflow` by class, so the service never imports the worker implementation.

**service.ts**

```ts
import { Injectable, Module } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { provideWorkflow, TemporalWorkflow } from '@usex/nestjs-temporal';
import type { Hello } from './contracts';

export abstract class HelloWorkflow extends TemporalWorkflow<Hello> {}

@Injectable()
export class Greeter {
  constructor(private readonly hello: HelloWorkflow) {}

  run(name: string) {
    return this.hello.execute({
      taskQueue: 'greetings',
      workflowId: randomUUID(),
      args: [name],
      workflowExecutionTimeout: '30s',
    });
  }
}

@Module({
  providers: [provideWorkflow(HelloWorkflow, 'hello'), Greeter],
  exports: [Greeter],
})
export class GreetingsModule {}
```

`execute()` resolves to the workflow result. Use `start()` with the same options to get a typed SDK handle for queries, signals, updates or cancellation.

**2. Connect Nest to Temporal.** This example starts a worker in the same process, prints `Hello, Ada!` and drains the worker before exiting.

**main.ts**

```ts
import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TemporalModule } from '@usex/nestjs-temporal';
import { Greeter, GreetingsModule } from './service';
import { GreetingWorkerModule } from './worker.module';

@Module({
  imports: [
    TemporalModule.forRoot({ address: 'localhost:7233', namespace: 'default' }),
    GreetingsModule,
    GreetingWorkerModule,
  ],
})
class AppModule {}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    console.log(await app.get(Greeter).run('Ada'));
  } finally {
    await app.close();
  }
}

void main();
```

**3. Add the contract and worker files.** Put all five files in the same directory. The workflow imports only types from the application. Nest constructs the activity provider in the worker process.

<details>
<summary><strong>Show contracts.ts, workflows.ts and worker.module.ts</strong></summary>

**contracts.ts**

```ts
export type Hello = (name: string) => Promise<string>;

export interface GreetingActivities {
  greet(name: string): Promise<string>;
}
```

**workflows.ts**

```ts
import { proxyActivities } from '@temporalio/workflow';
import type { GreetingActivities, Hello } from './contracts';

const { greet } = proxyActivities<GreetingActivities>({
  startToCloseTimeout: '10s',
});

export const hello: Hello = async function hello(name) {
  return greet(name);
};
```

**worker.module.ts**

```ts
import { Injectable, Module } from '@nestjs/common';
import { Activities, Activity, TemporalModule } from '@usex/nestjs-temporal/worker';
import type { GreetingActivities } from './contracts';

@Injectable()
@Activities()
class Greetings implements GreetingActivities {
  @Activity()
  async greet(name: string) {
    return 'Hello, ' + name + '!';
  }
}

@Module({
  imports: [
    TemporalModule.registerWorker({
      taskQueue: 'greetings',
      workflowsPath: require.resolve('./workflows'),
    }),
  ],
  providers: [Greetings],
})
export class GreetingWorkerModule {}
```

</details>

**4. Run it.** Start Temporal at `localhost:7233` with namespace `default`. Compile as CommonJS with [decorator metadata enabled](docs/testing.md#compile-the-quick-start). Run `node dist/main.js` from the project root. If other workers poll `greetings`, use a unique queue in both registrations.

## Set defaults once

For a producer that always uses the same queue, replace the `provideWorkflow` registration above with a feature import. The class token stays the same. Inject it into a service and call `this.hello.execute(name)` or `this.hello.start(name)`. The callback below creates a fresh execution per call. For retried business requests, derive the ID from the business key instead.

```ts
import { TemporalModule } from '@usex/nestjs-temporal';

@Module({
  imports: [
    TemporalModule.forFeature([{
      workflow: HelloWorkflow,
      name: 'hello',
      taskQueue: 'greetings',
      workflowId: () => randomUUID(),
      workflowExecutionTimeout: '30s',
    }]),
  ],
  providers: [Greeter],
  exports: [Greeter],
})
export class GreetingsModule {}
```

[Work with running workflows](docs/workflow-client.md) · [Validate activities](docs/pipeline.md) · [Create schedules](docs/schedules.md) · [Generate contracts](docs/tooling.md) · [Test without a server](docs/mocks.md) · [Upgrade to 1.0](docs/releases.md)

## Choose a deployment

| Process | What to import | What to register |
| --- | --- | --- |
| API only | `@usex/nestjs-temporal` | `forRoot()` and your producer module. Remove `GreetingWorkerModule` and its import. |
| Worker only | `@usex/nestjs-temporal/worker` | `forRoot({ client: false })`, `registerWorker()` and the activity providers. |
| Combined | Both entry points | One root with the producer and worker modules shown above. |
| Tests | `@usex/nestjs-temporal/testing` | Mock an activity or run an isolated Temporal test environment. |

For a separate API and worker, match the **namespace**, **task queue** and **workflow name**. Keep network or database work in activities so workflow history remains replayable.

## Run the sample

From this repository, with Docker running, the Lite stack provides a persistent local server and [Temporal UI](http://127.0.0.1:8234).

```sh
npm ci
npm run lite:up
npm run sample:lite   # Hello, Ada!
npm run test:lite     # Nine live scenarios
npm run test:features # Encrypted workflows and scoped activities
npm run lite:down     # Keep the SQLite volume
```

## Guides

| I want to… | Read |
| --- | --- |
| Inject the native client, configure named connections or use async factories | [Modules and connections](docs/modules.md) |
| Route activities, handle retries and keep workflows deterministic | [Workflows and activities](docs/workflows.md) |
| Signal a workflow, wait for an update or compensate a failed order | [Workflow recipes](docs/recipes.md) |
| Run Express, Fastify, Apollo, Mercurius or Nest TCP | [Local development](docs/local.md) |
| Configure Cloud, schedules, visibility, worker limits or telemetry | [Operations](docs/operations.md) |
| Test a provider, replay history or ship a bundle | [Testing and troubleshooting](docs/testing.md) |
| Check SDK versions, experimental APIs and tested deployments | [Verification matrix](docs/coverage.md) |

[Contributing](CONTRIBUTING.md) · [Brand assets](docs/brand.md) · [MIT license](LICENSE)

Independent community integration for NestJS and Temporal.
