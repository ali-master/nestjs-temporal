# 0.9.0 • SQL adapters

All adapters are exported by /outbox. Use postgresQuery(pool) for node-postgres, prismaQuery(prisma) for Prisma, typeormQuery(dataSource.manager) for TypeORM, or drizzleQuery(db, sql) with the Drizzle sql tag. Use the same adapter on the transaction handle for enqueue. With TypeORM pass the transactional EntityManager. With Drizzle pass the transaction object and sql. Queries use static SQL with PostgreSQL bind variables. No ORM is loaded by the library. Do not feed user SQL to adapters.

See [outbox](outbox.md) for dispatch and recovery. The optional tests/outbox-live.cjs script expects a fresh local PostgreSQL database and node-postgres, TypeORM, Prisma Client and Drizzle available on NODE_PATH. Use a disposable database. It creates a table and leaves it for inspection.
