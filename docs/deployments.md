# 0.8.0 • Deployment versioning

Spread `...versionedWorker('orders','build-42','PINNED')` into Worker options. Use AUTO_UPGRADE only for replay-compatible Workflows. Do not mix deployment options with legacy buildId settings.

For authorized operators construct `const d = new TemporalDeployment(client, 'orders')`. After Workers are polling, use `const current = await d.describe()` and `await d.ramp('build-42', 10, current.conflictToken)`. Check failures and latency, then read a fresh token before promote(buildId, token). A stale token must trigger a new review. The library never promotes on bootstrap. Server support and deployment permissions are required. Tests exercise RPC inputs, not production traffic shifts.
