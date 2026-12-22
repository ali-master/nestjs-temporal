import { generateContracts, bundleWorkflows } from '../lib/tooling';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
it('builds a worker bundle and generates class contracts without evaluating a workflow file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'temporal-tools-'));
  try {
    const input = join(dir, 'input.ts'),
      out = join(dir, 'order.ts');
    await writeFile(
      input,
      "throw Error('do not run'); export async function order(id:number){}",
    );
    expect(await generateContracts(input, out)).toEqual(['order']);
    expect(await readFile(out, 'utf8')).toContain(
      'OrderWorkflow extends TemporalWorkflow<typeof import("./input.js").order>',
    );
    await expect(generateContracts(input, input)).rejects.toThrow();
    const bundle = await bundleWorkflows(
      { workflowsPath: 'sample/src/workflows.ts' },
      join(dir, 'worker.js'),
    );
    expect(await readFile(bundle.codePath, 'utf8')).toContain('hello');
  } finally {
    await rm(dir, { recursive: true });
  }
});
