---
name: nestjs-temporal-health
description: "Implement NestJS Terminus health endpoints for @usex/nestjs-temporal. Use when diagnosing Worker liveness, missing pools, namespace readiness, strict poll checks or graceful shutdown."
---

# Check the right Temporal component

Identify the process role and the registered pool and connection names. A queue name, a Worker pool name and a connection name can all differ. For `@usex/nestjs-temporal` 1.0.0 use `@nestjs/terminus` 12.2.1 or later in 12.x.

## Expose a Worker liveness probe

Import `TerminusModule` and `TemporalHealthModule` into the module containing the controller. Register the controller in `controllers`. The example targets a pool registered with `name: 'packing'`. Use the literal `'default'` for an unnamed pool.

```ts
import { Controller, Get, Module } from '@nestjs/common';
import { HealthCheck, HealthCheckService, TerminusModule } from '@nestjs/terminus';
import { TemporalHealthIndicator, TemporalHealthModule } from '@usex/nestjs-temporal/health';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly temporal: TemporalHealthIndicator,
  ) {}

  @Get('live')
  @HealthCheck()
  live() {
    return this.health.check([() => this.temporal.checkWorker('packing')]);
  }
}

@Module({
  imports: [TerminusModule, TemporalHealthModule],
  controllers: [HealthController],
})
export class HealthModule {}
```

## Interpret failures

- `checkWorker` resolves static and managed pools in this process. If the pool is missing, verify registration and bootstrap in the same Nest application. A producer-only API cannot use it to inspect a remote fleet.
- A busy Worker can have zero outstanding polls. Reserve `checkWorker('packing', 'polls', true)` for an explicit poll diagnostic. Keep routine liveness independent of poll count and external network failures.
- For a client-enabled process, use `health.check([() => temporal.checkConnection('namespace', 'east', 3000)])` on a separate readiness route. Here `east` is the connection name. Pass `undefined` for the default connection. This requires namespace describe permission. A disabled client cannot satisfy this probe.
- Choose one shutdown owner. When Nest handles process signals, configure SDK shutdown signals consistently before creating Workers. Await `app.close()` in tests and manual shutdown paths.

Verify HTTP 200 after bootstrap and HTTP 503 for a missing pool in an isolated test. Check a busy Worker separately from an idle one. Keep diagnostic error details private.

[Health indicators and probe semantics](https://github.com/ali-master/nestjs-temporal/blob/v1.0.0/docs/health.md)
