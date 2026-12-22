# 0.8.0 • External completion

Register provideActivityCompletion(connectionName?) in a module and inject TemporalActivityCompletion. A Worker persists its task token in trusted storage before throwing CompleteAsyncError. After authenticating the callback, use a business key to retrieve the token. Use heartbeat(token, progress), complete(token, result), fail(token, error) or cancel(token, details). The last method reports cancellation. Never expose task tokens in public URLs or logs. Handle expired attempts and repeated callbacks explicitly.
