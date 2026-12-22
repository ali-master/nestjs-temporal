# 0.5.0 • Unit testing

Import TemporalTestingModule.forRoot({workflows:[Job]}) from /testing instead of the real module in a Nest test. Get TemporalMockService from the testing module and configure `service.mockWorkflow(Job).resolve('ok')` or reject(error) or implement(fn). For existing imports override the Job provider with `new TemporalMockService().mockWorkflow(Job)` before compiling.

Use onQuery, onSignal and onUpdate with wire names and functions. Inspect starts and signals. Mock handles support result, query, signal and executeUpdate. This is an in-memory unit double without server identity, cancellation, timeout or retry semantics. Configure before starting. Mocks expect feature arguments by default. To mock a provider registered with provideWorkflow, call `service.mockWorkflow(Job).useStartOptions().resolve('ok')`. That mode takes the ID and arguments from the SDK options object. Use mockActivity(name, fn) followed by runActivity(name, ...args) for an isolated SDK activity context.

Register `expect.extend(temporalMatchers)` with Jest or Vitest, then use `expect(service).toHaveStartedWorkflow(Job)`. Augment the runner's matcher interface for TypeScript or assert `temporalMatchers.toHaveStartedWorkflow(service, Job).pass` directly.
