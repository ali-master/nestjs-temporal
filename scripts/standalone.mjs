import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';

for (const adapter of ['express', 'fastify'])
  test(adapter + ' and worker drain on Ctrl+C', async () => {
    const args = [process.argv[2] ?? 'localhost:7233', randomUUID()];
    function launch(name, ...extra) {
      const child = spawn(
        process.execPath,
        ['sample/dist/' + name + '.js', ...args, ...extra],
        { stdio: ['ignore', 'pipe', 'inherit'], timeout: 60000 },
      );
      const exit = once(child, 'exit');
      const ready = Promise.race([
        once(child.stdout, 'data', { signal: AbortSignal.timeout(20000) }),
        exit.then(() => {
          throw Error(name + ' exited before startup');
        }),
      ]);
      return { child, exit, ready };
    }
    const worker = launch('worker');
    const api = launch('http', adapter, '0');
    try {
      const [, [message]] = await Promise.all([worker.ready, api.ready]);
      const url = message
        .toString()
        .trim()
        .replace(/^POST /, '');
      assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/hello$/);
      const res = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(35000),
      });
      assert.equal(await res.text(), 'Hello, Ada!');
    } finally {
      for (const { child } of [api, worker])
        if (child.exitCode === null) child.kill('SIGINT');
      assert.deepEqual(await Promise.all([api.exit, worker.exit]), [
        [0, null],
        [0, null],
      ]);
    }
  });
