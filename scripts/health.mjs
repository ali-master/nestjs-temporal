import { Connection } from '@temporalio/client';
import assert from 'node:assert/strict';
const full = process.argv[2] === 'full';
const env = process.env;
const port = full ? (env.FULL_PORT ?? 7233) : (env.LITE_PORT ?? 7234);
const ui = full ? (env.FULL_UI ?? 8233) : (env.LITE_UI ?? 8234);
const connection = await Connection.connect({ address: '127.0.0.1:' + port });
try {
  await connection.withDeadline(Date.now() + 10000, async () => {
    for (const namespace of ['default', 'second']) {
      const d = await connection.workflowService.describeNamespace({
        namespace,
      });
      assert.equal(d.namespaceInfo.name, namespace);
    }
    const attrs = await connection.operatorService.listSearchAttributes({
      namespace: 'default',
    });
    assert.ok(attrs.customAttributes.OrderRef);
  });
  const response = await fetch('http://127.0.0.1:' + ui, {
    signal: AbortSignal.timeout(5000),
  });
  assert.ok(response.ok);
  if (full) {
    const metrics = 'http://127.0.0.1:' + (env.FULL_METRICS ?? 19090);
    const { data } = await (
      await fetch(metrics + '/api/v1/query?query=up', {
        signal: AbortSignal.timeout(5000),
      })
    ).json();
    assert.ok(
      data.result.some(
        (row) => row.metric.job === 'temporal' && row.value[1] === '1',
      ),
    );
  }
  console.log('Temporal ready on ' + port);
} finally {
  await connection.close();
}
