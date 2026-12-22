# 0.6.0 • Health

Install @nestjs/terminus 12. Namespace-only checks work without the Worker SDK. Worker checks resolve static pools and pools started by TemporalWorkerManager. Import TemporalHealthModule from /health and TerminusModule for your controller. Inject TemporalHealthIndicator as temporal and pass callbacks to the Terminus HealthCheckService.

```ts
return health.check([
  () => temporal.checkConnection('namespace', 'east', 3000),
  () => temporal.checkWorker('orders'),
])
```

Connection health requires permission to describe the configured namespace. Missing or disabled clients fail closed. Worker names default to the literal 'default' for unnamed pools. Use checkWorker('orders', 'polls', true) to require an outstanding poll. Busy Workers can have none, so avoid this strict test for Kubernetes liveness. Terminus reports shutdown separately. Protect diagnostic endpoints.
