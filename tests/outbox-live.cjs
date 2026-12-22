const assert = require('node:assert/strict');
const {Pool} = require('pg');
const {DataSource} = require('typeorm');
const {PrismaClient} = require('@prisma/client');
const {drizzle} = require('drizzle-orm/node-postgres');
const {sql} = require('drizzle-orm');
const {
  prismaQuery,
  postgresQuery,
  drizzleQuery,
  typeormQuery,
  TemporalOutbox,
  outboxSchema,
} = require('../dist/outbox');

async function deliver(pool, address) {
  assert.match(address, /^127\.0\.0\.1:\d+$/);
  const {Client, Connection} = require('@temporalio/client');
  const {NativeConnection, Worker} = require('@temporalio/worker');
  const id = 'dispatch-' + require('node:crypto').randomUUID();
  const connection = await Connection.connect({address});
  let native;
  try {
    native = await NativeConnection.connect({address});
    const client = new Client({connection});
    const db = postgresQuery(pool);
    const outbox = new TemporalOutbox(db, client);
    let calls = 0;
    const worker = await Worker.create({
      connection: native,
      taskQueue: id,
      workflowsPath: require.resolve('../sample/dist/workflows'),
      activities: {
        greet: async (value) => {
          calls++;
          return value;
        },
      },
    });
    await worker.runUntil(async () => {
      await outbox.enqueue(db, 'hello', {
        workflowId: id,
        taskQueue: id,
        args: ['delivered'],
      });
      assert.equal(await outbox.dispatchOne(), 'delivered');
      assert.equal(
        await connection.withDeadline(Date.now() + 30000, () =>
          client.workflow.getHandle(id).result(),
        ),
        'delivered',
      );
      // Simulate losing the database acknowledgement after a successful start.
      await pool.query(
        "UPDATE temporal_outbox SET status='pending', due=now() WHERE workflow_id=$1",
        [id],
      );
      assert.equal(await outbox.dispatchOne(), 'delivered');
      assert.equal(await outbox.dispatchOne(), 'idle');
      assert.equal(calls, 1);
    });
    console.log('Temporal delivery and recovery passed');
  } finally {
    await Promise.all([connection.close(), native?.close()]);
  }
}

async function run() {
  const url = process.env.DATABASE_URL;
  assert.equal(new URL(url).hostname, '127.0.0.1');
  const pool = new Pool({connectionString: url}),
    orm = new DataSource({type: 'postgres', url}),
    prisma = new PrismaClient();
  const starts = [];
  const client = {
    workflow: {start: async (_, opts) => starts.push(opts.workflowId)},
  };
  const box = new TemporalOutbox(postgresQuery(pool), client);
  try {
    await pool.query(outboxSchema);
    await orm.initialize();
    const db = drizzle(pool);
    for (const [name, transaction] of Object.entries({
      prisma: (fn) => prisma.$transaction((tx) => fn(prismaQuery(tx))),
      typeorm: (fn) => orm.transaction((tx) => fn(typeormQuery(tx))),
      drizzle: (fn) => db.transaction((tx) => fn(drizzleQuery(tx, sql))),
    })) {
      const add = (tx) =>
        box.enqueue(tx, 'job', {
          workflowId: name,
          taskQueue: 'q',
          args: ["x';--"],
        });
      await assert.rejects(
        transaction(async (tx) => {
          await add(tx);
          throw Error('rollback');
        }),
        /rollback/,
      );
      assert.equal(await box.dispatchOne(), 'idle');
      await transaction(add);
      await transaction(add);
      const dispatcher = new TemporalOutbox(
        name === 'typeorm'
          ? typeormQuery(orm.manager)
          : name === 'drizzle'
            ? drizzleQuery(db, sql)
            : prismaQuery(prisma),
        client,
      );
      const results = await Promise.all([
        dispatcher.dispatchOne(),
        dispatcher.dispatchOne(),
      ]);
      assert.deepEqual(results.sort(), ['delivered', 'idle']);
      console.log(name, 'passed');
    }
    assert.deepEqual(starts, ['prisma', 'typeorm', 'drizzle']);
    if (process.env.TEMPORAL_ADDRESS)
      await deliver(pool, process.env.TEMPORAL_ADDRESS);
  } finally {
    await Promise.all([
      prisma.$disconnect(),
      pool.end(),
      orm.isInitialized && orm.destroy(),
    ]);
  }
}

run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
