import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const cwd = mkdtempSync(join(tmpdir(), 'temporal-consumer-'));
const run = (bin, args) =>
  execFileSync(bin, args, {
    cwd,
    encoding: 'utf8',
    timeout: 180000,
    maxBuffer: 4_000_000,
  });
const save = (name, body) => writeFileSync(join(cwd, name), body);
const install = (...packages) =>
  run('npm', ['install', '--no-fund', '--no-audit', ...packages]);
try {
  const [pack] = JSON.parse(
    execFileSync('npm', ['pack', '--json', '--pack-destination', cwd], {
      encoding: 'utf8',
    }),
  );
  for (const { path } of pack.files) {
    assert.match(
      path,
      /^(?:dist\/.+\.(?:d\.ts|js)|schematics\/[a-z-]+\.json|assets\/[\w-]+\.(?:png|svg)|docs\/[\w-]+\.md|README\.md|CONTRIBUTING\.md|LICENSE|package\.json)$/,
    );
    if (path.endsWith('.png')) continue;
    const source = readFileSync(path, 'utf8');
    assert.doesNotMatch(
      source,
      /BEGIN [\w ]*PRIVATE KEY|npm_[a-zA-Z0-9]{30,}|\/Users\//i,
    );
    if (path.endsWith('.md')) {
      for (const match of source.matchAll(/\]\(([^)#]+)\)|src="([^"]+)"/g)) {
        const target = match[1] ?? match[2];
        if (
          !target.startsWith('https://') &&
          !target.startsWith('http://127.0.0.1:')
        )
          assert.ok(
            pack.files.some(
              (f) => resolve(f.path) === resolve(dirname(path), target),
            ),
            target,
          );
      }
    }
  }
  save('package.json', JSON.stringify({ name: 'consumer', private: true }));
  const versions = JSON.parse(readFileSync('package.json')).devDependencies;
  const deps = (names) => names.map((name) => name + '@' + versions[name]);
  install(
    './' + pack.filename,
    ...deps([
      '@nestjs/terminus',
      '@nestjs/core',
      '@nestjs/common',
      'reflect-metadata',
      'rxjs',
      '@temporalio/client',
      'typescript',
      '@types/node',
    ]),
  );
  assert.ok(!existsSync(join(cwd, 'node_modules/@temporalio/worker')));
  save(
    'tsconfig.json',
    JSON.stringify({
      compilerOptions: {
        module: 'NodeNext',
        target: 'ES2022',
        strict: true,
        types: ['node'],
        outDir: 'dist',
        rootDir: '.',
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
      },
      include: ['*.ts'],
    }),
  );
  const snippets = [
    ...readFileSync('README.md', 'utf8').matchAll(
      /\*\*([\w.-]+\.ts)\*\*\s+`{3}ts\n([\s\S]*?)`{3}/g,
    ),
  ];
  assert.equal(snippets.length, 5);
  for (const [, file, code] of snippets) {
    if (file === 'service.ts' || file === 'contracts.ts') save(file, code);
  }
  save(
    'client.ts',
    `import {TemporalHealthModule} from '@usex/nestjs-temporal/health'
 import {TemporalModule, Client} from '@usex/nestjs-temporal'
 import {Module} from '@nestjs/common'
 import {NestFactory} from '@nestjs/core'
 import {getTemporalClientToken} from '@usex/nestjs-temporal'
 import {GreetingsModule, Greeter} from './service'
 @Module({imports:[TemporalModule.forRoot(), TemporalHealthModule, GreetingsModule]}) class App{}
 void NestFactory.createApplicationContext(App,{logger:false,abortOnError:false}).then(async app=>{
 if(!(app.get(Greeter) instanceof Greeter))throw Error('Missing workflow producer')
 if(!(app.get(getTemporalClientToken()) instanceof Client))throw Error('Missing client')
 if(Object.keys(require.cache).some(p=>p.includes('@temporalio/core-bridge')))throw Error('Native bridge loaded')
 await app.close()
 })`,
  );
  run('node_modules/.bin/tsc', []);
  run('node', ['dist/client.js']);
  run('node', [
    '--input-type=module',
    '-e',
    "import { TemporalModule } from '@usex/nestjs-temporal'; TemporalModule.forRoot()",
  ]);
  install(
    ...deps([
      '@temporalio/worker',
      '@temporalio/activity',
      '@temporalio/workflow',
    ]),
  );
  for (const [, file, code] of snippets) save(file, code);
  install(...deps(['@babel/parser']));
  run('node_modules/.bin/nest-temporal', [
    'contracts',
    'workflows.ts',
    'generated.ts',
  ]);
  assert.match(
    readFileSync(join(cwd, 'generated.ts'), 'utf8'),
    /class HelloWorkflow/,
  );
  run('node_modules/.bin/tsc', []);
  assert.match(run('node', ['dist/main.js']), /Hello, Ada!/);
  install(...deps(['@temporalio/testing']));
  save(
    'testing.ts',
    `import {MockActivityEnvironment,TestWorkflowEnvironment} from '@usex/nestjs-temporal/testing'
    import assert from 'node:assert/strict'
    assert.ok(new MockActivityEnvironment().context)
    assert.equal(typeof TestWorkflowEnvironment.createTimeSkipping, 'function')`,
  );
  run('node_modules/.bin/tsc', []);
  run('node', ['dist/testing.js']);
  console.log(
    pack.filename,
    pack.files.length,
    'files',
    pack.size,
    'bytes, client and quick start passed',
  );
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
