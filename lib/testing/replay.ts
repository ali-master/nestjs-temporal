import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker, type ReplayWorkerOptions } from '@temporalio/worker';
import { readFile } from 'node:fs/promises';
export async function replayFiles(
  options: ReplayWorkerOptions,
  paths: string[],
) {
  if (!paths.length) throw Error('At least one history is required');
  for (const file of paths) {
    try {
      await Worker.runReplayHistory(
        options,
        JSON.parse(await readFile(file, 'utf8')),
      );
    } catch (e) {
      throw new Error('Replay failed for ' + file, { cause: e });
    }
  }
}
export async function withTimeSkipping<T>(
  fn: (environment: TestWorkflowEnvironment) => Promise<T>,
  options?: Parameters<typeof TestWorkflowEnvironment.createTimeSkipping>[0],
) {
  const env = await TestWorkflowEnvironment.createTimeSkipping(options);
  try {
    return await fn(env);
  } finally {
    await env.teardown();
  }
}
