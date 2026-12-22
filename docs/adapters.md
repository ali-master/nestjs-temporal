# 0.9.0 • SQL adapters

All adapters are exported by /outbox. Use postgresQuery(pool) for node-postgres, prismaQuery(prisma) for Prisma, typeormQuery(dataSource.manager) for TypeORM, or drizzleQuery(db, sql) with the Drizzle sql tag. Use the same adapter on the transaction handle for enqueue. With TypeORM pass the transactional EntityManager. With Drizzle pass the transaction object and sql. Queries use static SQL with PostgreSQL bind variables. No ORM is loaded by the library. Do not feed user SQL to adapters.

See [outbox](outbox.md) for dispatch and recovery. The optional tests/outbox-live.cjs script expects a fresh local PostgreSQL database and node-postgres, TypeORM, Prisma Client and Drizzle available on NODE_PATH. Use a disposable database. It creates a table and leaves it for inspection.

## Verify against PostgreSQL

Use a fresh, **disposable** database on 127.0.0.1. Replace the example URL before running the commands. Install test dependencies in a temporary directory to keep the application lockfile unchanged. The Prisma model only enables client generation. The test creates its own outbox table with SQL.

```sh
npm run build:sample
npm run lite:up
export DATABASE_URL='postgresql://user:password@127.0.0.1:5432/outbox_test'
fixture=$(mktemp -d)
(
  cd "$fixture" || exit 1
  npm init -y
  npm install prisma@6.19.0 @prisma/client@6.19.0 pg@8 typeorm@0.3 drizzle-orm@0.45
  cat > schema.prisma <<'PRISMA'
generator client {
  provider = "prisma-client-js"
}
datasource db {
  provider = "postgresql"
  url = env("DATABASE_URL")
}
model Marker {
  id String @id
}
PRISMA
  npx prisma generate
)
NODE_PATH="$fixture/node_modules" TEMPORAL_ADDRESS=127.0.0.1:7234 node tests/outbox-live.cjs
```

Each ORM test rolls back an enqueue, repeats an insert and races two dispatchers with a recording client. The optional TEMPORAL_ADDRESS step uses node-postgres and a real Worker. It simulates a lost acknowledgement and verifies the repeated start only calls the greeting Activity once. Omit TEMPORAL_ADDRESS to test the ORM transactions alone. Remove the temporary fixture and database after the run.
