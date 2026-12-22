# Contributing

Use npm and Node 22.14+, 24 or 26 on a supported platform. This checkout also uses Docker Compose v2 or newer and a POSIX shell. On a clean checkout run the following commands in sequence.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run full:up
npm run lite:up
npm run smoke:full
npm run smoke:lite
npm run test:full
npm run test:lite
npm run test:features
npm run test:features -- localhost:7233
node tests/tracing-live.cjs
node tests/tracing-live.cjs 127.0.0.1:7233
npm run test:transports
npm run test:standalone
npm run test:graphql
npm run test:operator
npm run test:pack
npm run lite:down
npm run full:down
```

Build before typechecking the examples. The package imports its public exports from `dist`. Run build scripts sequentially because each replaces that directory. The first SDK time-skipping test may download a binary. The GraphQL project uses its own lockfile and packs the local package during installation.

For local development run `npm pack`, then install the resulting tarball in an existing Nest application with `npm install /absolute/path/to/usex-nestjs-temporal-1.0.0.tgz`. Use the filename printed by `npm pack`. Install SDK peers at 1.28.0 as shown in the [quick start](README.md).

Use conventional commits such as `feat(worker)` and `test(client)`. Run `npm run format` before submitting. Retain the MIT attribution. Use separate disposable checkouts for the compatibility matrix. `scripts/nest11.mjs` changes package and lock files in CI only. No Cloud credentials are needed.
