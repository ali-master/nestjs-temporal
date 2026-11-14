import { bundleWorkflowCode } from '@temporalio/worker';
import { writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { join } from 'node:path';

async function build() {
  const { code } = await bundleWorkflowCode({
    workflowsPath: require.resolve('./advanced'),
  });
  assert.doesNotMatch(
    code,
    /@nestjs\/|@temporalio\/(?:worker|core-bridge)\/|@usex\/nestjs-temporal|node_modules\/grpc/,
  );
  await writeFile(join(__dirname, 'bundle.js'), code);
}
void build();
