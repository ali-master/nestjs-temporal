# 0.4.0 • Worker events

Inject the named TemporalWorker. Subscribe with `worker.on('started', handler)` during module initialization before bootstrap. Events are starting, started, failed(error), stopping and stopped. The failed event covers startup and background polling failures. Remove handlers with off. Events are synchronous, so handlers should not block or throw. Use the existing error, live and ready properties for current state.
