import { readFile, writeFile, rename, rm, mkdir } from 'node:fs/promises';
import { relative, dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { BundleOptions } from '@temporalio/worker';

export async function writeArtifact(path: string, contents: string) {
  const tmp = path + '.' + randomUUID();
  await mkdir(dirname(path), { recursive: true });
  try {
    await writeFile(tmp, contents, { flag: 'wx' });
    await rename(tmp, path);
  } finally {
    await rm(tmp, { force: true });
  }
}
export async function bundleWorkflows(options: BundleOptions, output: string) {
  if (resolve(options.workflowsPath) === resolve(output))
    throw Error('Use a separate output');
  const { bundleWorkflowCode } = await import('@temporalio/worker');
  const { code } = await bundleWorkflowCode({
    ...options,
    workflowsPath: resolve(options.workflowsPath),
  });
  await writeArtifact(output, code);
  return { codePath: resolve(output) };
}
export async function generateContracts(entry: string, output: string) {
  if (resolve(entry) === resolve(output)) throw Error('Use a separate output');
  const { parse } = await import('@babel/parser');
  const ast = parse(await readFile(entry, 'utf8'), {
    sourceType: 'module',
    plugins: ['typescript'],
  });
  const names: string[] = [];
  for (const statement of ast.program.body) {
    if (statement.type !== 'ExportNamedDeclaration') continue;
    const d = statement.declaration;
    if (d?.type === 'FunctionDeclaration' && d.async && d.id)
      names.push(d.id.name);
    if (d?.type === 'VariableDeclaration')
      for (const v of d.declarations)
        if (
          v.id.type === 'Identifier' &&
          (v.init?.type === 'FunctionExpression' ||
            v.init?.type === 'ArrowFunctionExpression') &&
          v.init.async
        )
          names.push(v.id.name);
  }
  if (!names.length) throw Error('Expected named async workflow exports');
  let path = relative(dirname(output), entry)
    .replaceAll('\\', '/')
    .replace(/\.[cm]?ts$/, (m) => m.replace('ts', 'js'));
  if (!path.startsWith('.')) path = './' + path;
  const tokens = new Set<string>();
  const lines = names.map((name) => {
    const token = name[0].toUpperCase() + name.slice(1) + 'Workflow';
    if (tokens.has(token)) throw Error('Duplicate token ' + token);
    tokens.add(token);
    return (
      'export abstract class ' +
      token +
      ' extends TemporalWorkflow<typeof import(' +
      JSON.stringify(path) +
      ').' +
      name +
      '> {}\nexport const ' +
      token +
      'Name = ' +
      JSON.stringify(name) +
      ';'
    );
  });
  await writeArtifact(
    output,
    "import { TemporalWorkflow } from '@usex/nestjs-temporal';\n" +
      lines.join('\n') +
      '\n',
  );
  return names;
}
