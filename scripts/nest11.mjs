// Use only in a disposable CI checkout. Resolve the matching GraphQL major too.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
if (process.env.CI !== 'true') throw new Error('Use a disposable CI checkout');
for (const cwd of ['.', 'sample/graphql']) {
  const path = cwd + '/package.json';
  const pkg = JSON.parse(readFileSync(path));
  for (const deps of [pkg.devDependencies, pkg.dependencies ?? {}]) {
    for (const name of Object.keys(deps)) {
      if (name.startsWith('@nestjs/') && name !== '@nestjs/terminus')
        deps[name] = /^@nestjs\/(apollo|mercurius|graphql)$/.test(name)
          ? '13.4.5'
          : '11.2.14';
    }
  }
  writeFileSync(path, JSON.stringify(pkg, null, 2));
  execFileSync(
    'npm',
    [
      'install',
      '--package-lock-only',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
    ],
    { cwd, stdio: 'inherit' },
  );
}
