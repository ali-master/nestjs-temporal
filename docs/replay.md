# 0.5.0 • Replay and virtual time

From /testing call `await replayFiles({ workflowsPath: require.resolve('./workflows') }, ['history.json'])` in CI. Use sanitized SDK history JSON from the previous release. An empty list or a failed replay rejects the promise. Keep the original error in cause. Use the same converters and interceptors as production.

Use `await withTimeSkipping(async env => { await env.sleep('1h') })` for an SDK test server with automatic teardown. A server binary or network access for the SDK download is required. Run a Worker using env.nativeConnection for real Workflows. Use mocks for offline tests.
