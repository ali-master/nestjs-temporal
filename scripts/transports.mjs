import { fork } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const args = [process.argv[3] ?? 'localhost:7233', 'transport-' + randomUUID()];
const worker = fork('sample/dist/worker.js', args, { timeout: 150000 });
const exited = once(worker, 'exit');
try {
  const [message] = await Promise.race([once(worker, 'message'), exited]);
  assert.equal(message, 'ready');
  const file =
    process.argv[2] === 'graphql'
      ? 'sample/graphql/dist/app.test.js'
      : 'sample/dist/transports.js';
  const [code] = await once(fork(file, args, { timeout: 115000 }), 'exit');
  assert.equal(code, 0);
} finally {
  if (worker.connected) worker.send('stop');
  const [code] = await exited;
  assert.equal(code, 0, 'worker did not shut down cleanly');
}
