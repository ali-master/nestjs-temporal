# 0.2.0 • Activity context

Import TemporalActivityContext from the worker entry point and inject it in a provider. Registering a worker makes the context available application-wide. Read workflowId, runId, activityId, attempt, heartbeatDetails, logger, info and cancellationSignal during a call. Pass cancellationSignal into I/O and call `this.context.heartbeat(progress)` to checkpoint. The current getter returns the underlying SDK Context. Never cache a getter result on a singleton.
