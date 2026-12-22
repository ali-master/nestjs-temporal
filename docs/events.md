# 0.4.0 • Worker events

Inject the named TemporalWorker. Subscribe with `worker.on('started', handler)` during module initialization before bootstrap. Events are starting, started, failed(error), stopping and stopped. The failed event covers startup and background polling failures. Remove handlers with off. Listeners run in registration order. A thrown error or rejected promise is logged without its payload and does not interrupt other listeners or cleanup. Shutdown does not wait for promises returned by listeners. Use the existing error, live and ready properties for current state.
