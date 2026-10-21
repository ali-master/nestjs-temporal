import { Lifecycle } from '../lib/services/lifecycle';
import { Injectable, Module, Scope } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { it, expect, vi } from 'vitest';
import {
  Client,
  Connection,
  InjectTemporalClient,
  getTemporalClientToken,
  getTemporalConnectionToken,
} from '../lib';
import {
  TemporalModule,
  Activities,
  Activity,
  getTemporalWorkerToken,
  TemporalWorker,
} from '../lib/worker';
import { ActivityExplorer } from '../lib/worker/activities';
import { NativeConnection, Worker } from '@temporalio/worker';

@Injectable()
class Config {
  createTemporalOptions() {
    return { namespace: 'payments' };
  }
}
@Module({ providers: [Config], exports: [Config] })
class Settings {}
@Injectable()
class Producer {
  constructor(@InjectTemporalClient('east') readonly client: Client) {}
}

it('supports factory, useClass, useExisting, imports, and isolated contexts', async () => {
  const make = () =>
    Test.createTestingModule({
      imports: [
        TemporalModule.forRootAsync({ name: 'east', useClass: Config }),
        TemporalModule.forRootAsync({
          name: 'west',
          imports: [Settings],
          useExisting: Config,
        }),
        TemporalModule.forRootAsync({
          imports: [Settings],
          inject: [Config],
          useFactory: async (c: Config) => ({
            ...c.createTemporalOptions(),
            address: '[::1]:7234',
            metadata: { a: '1' },
            connectionOptions: { metadata: { b: '2' } },
          }),
        }),
      ],
      providers: [Producer],
    }).compile();
  const a = await make(),
    b = await make();
  try {
    expect(a.get(Producer).client.options.namespace).toBe('payments');
    expect(a.get(Producer).client).not.toBe(b.get(Producer).client);
    expect(a.get(getTemporalClientToken('west'))).not.toBe(
      a.get(Producer).client,
    );
    const conn = a.get<Connection>(getTemporalConnectionToken());
    expect(conn.options.address).toBe('[::1]:7234');
    expect(conn.options.metadata).toMatchObject({ a: '1', b: '2' });
  } finally {
    await a.close();
    await b.close();
  }
});
it('borrows instances and closes factory-owned clients exactly once', async () => {
  const borrowed = Connection.lazy(),
    owned = Connection.lazy();
  const external = vi.spyOn(borrowed, 'close'),
    internal = vi.spyOn(owned, 'close');
  const app = await Test.createTestingModule({
    imports: [
      TemporalModule.forRoot({ connection: borrowed }),
      TemporalModule.forRoot({ name: 'owned', connection: async () => owned }),
    ],
  }).compile();
  await app.init();
  await app.close();
  expect(internal).toHaveBeenCalledTimes(1);
  expect(external).not.toHaveBeenCalled();
  await borrowed.close();
});
it('reports missing connection names', async () => {
  await expect(
    Test.createTestingModule({
      imports: [
        TemporalModule.registerWorker({
          connectionName: 'missing',
          taskQueue: 'q',
        }),
      ],
    }).compile(),
  ).rejects.toThrow(/missing/);
});
it('rejects duplicate roots', async () => {
  await expect(
    Test.createTestingModule({
      imports: [
        TemporalModule.forRoot({ client: false }),
        TemporalModule.forRoot({ client: false }),
      ],
    }).compile(),
  ).rejects.toThrow(/Duplicate Temporal/);
});
it('rejects duplicate workers', async () => {
  const options = { taskQueue: 'x' };
  await expect(
    Test.createTestingModule({
      imports: [
        TemporalModule.forRoot({ client: false }),
        TemporalModule.registerWorker(options),
        TemporalModule.registerWorker(options),
      ],
    }).compile(),
  ).rejects.toThrow(/Duplicate Temporal/);
});
class Base {
  constructor(readonly value: string) {}
  @Activity('read')
  async inherited() {
    return this.value;
  }
  @Activity()
  async hidden() {
    return 'base';
  }
}
@Activities({ taskQueue: 'q' })
class Jobs extends Base {
  override async hidden() {
    return 'override';
  }
}
it('binds a factory instance once, inherits methods and ignores undecorated overrides', async () => {
  const app = await Test.createTestingModule({
    imports: [
      TemporalModule.forRoot({ client: false }),
      TemporalModule.registerWorker({ taskQueue: 'q' }),
    ],
    providers: [
      { provide: 'jobs', useFactory: () => new Jobs('injected') },
      { provide: 'alias', useExisting: 'jobs' },
    ],
  }).compile();
  try {
    const e = app.get(ActivityExplorer);
    expect(await e.collect('one', 'q').read()).toBe('injected');
    expect(Object.keys(e.collect('two', 'q'))).toEqual(['read']);
    expect(e.collect('one', 'other')).toEqual({});
    expect(() => e.collect('one', 'q', { read: () => 0 })).toThrow(
      /Duplicate activity/,
    );
    expect(() => e.collect('one', 'q', { other: 1 })).toThrow(/function/);
  } finally {
    await app.close();
  }
});
it.each([Scope.REQUEST, Scope.TRANSIENT])(
  'rejects non-singleton providers %s',
  async (scope) => {
    @Injectable({ scope })
    @Activities()
    class Bad {
      @Activity() async run() {}
    }
    const app = await Test.createTestingModule({
      imports: [
        TemporalModule.forRoot({ client: false }),
        TemporalModule.registerWorker({ taskQueue: 'q' }),
      ],
      providers: [Bad],
    }).compile();
    await expect(app.init()).rejects.toThrow(/singleton/);
  },
);
it.each([{ workflowsPath: 'a', workflowBundle: { code: 'b' } }, {}])(
  'rejects invalid sources before connecting',
  async (options) => {
    const app = await Test.createTestingModule({
      imports: [
        TemporalModule.forRoot({ client: false }),
        TemporalModule.registerWorker({ taskQueue: 'q', ...options }),
      ],
    }).compile();
    await expect(app.init()).rejects.toThrow(/workflowsPath|No workflows/);
  },
);
it('rolls back a running worker when the next connection fails', async () => {
  const close = vi.fn(),
    shutdown = vi.fn();
  const create = vi
    .spyOn(Worker, 'create')
    .mockResolvedValue({
      getState: () => 'RUNNING',
      run: async () => {},
      shutdown,
    } as unknown as Worker);
  try {
    const app = await Test.createTestingModule({
      imports: [
        TemporalModule.forRoot({ client: false }),
        ...['a', 'b'].map((name) =>
          TemporalModule.registerWorker({
            name,
            taskQueue: name,
            activities: { f: () => 0 },
            connection: async () => {
              if (name === 'b') throw new Error('offline');
              return { close } as unknown as NativeConnection;
            },
          }),
        ),
      ],
    }).compile();
    await expect(app.init()).rejects.toThrow('offline');
    expect(close).toHaveBeenCalledTimes(1);
    expect(shutdown).toHaveBeenCalledTimes(1);
    expect(
      app.get<TemporalWorker>(getTemporalWorkerToken('a')).worker,
    ).toBeDefined();
  } finally {
    create.mockRestore();
  }
});

it('waits for startup, drains once and leaves the borrowed native connection open', async () => {
  const opened = Promise.withResolvers<Worker>();
  const loop = Promise.withResolvers<void>();
  const native = { close: vi.fn() } as unknown as NativeConnection;
  const create = vi.spyOn(Worker, 'create').mockReturnValue(opened.promise);
  const shutdown = vi.fn(() => loop.resolve());
  try {
    const worker = new TemporalWorker(
      'life',
      {},
      {
        taskQueue: 'q',
        connection: native,
        activities: { ping: () => 1 },
        maxCachedWorkflows: 0,
        shutdownForceTime: 3000,
      },
      { collect: () => ({ ping: () => 1 }) } as unknown as ActivityExplorer,
    );
    const start = worker.start();
    expect(worker.ready).toBe(false);
    expect(worker.start()).toBe(start);
    const stopping = worker.stop();
    expect(worker.stop()).toBe(stopping);
    opened.resolve({
      getState: () => 'RUNNING',
      getStatus: () => ({ hasOutstandingWorkflowPoll: false }),
      run: () => loop.promise,
      shutdown,
    } as unknown as Worker);
    await Promise.all([start, stopping]);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        maxCachedWorkflows: 0,
        shutdownForceTime: 3000,
      }),
    );
    expect(worker.ready).toBe(false);
    expect(shutdown).toHaveBeenCalledTimes(1);
    expect(native.close).not.toHaveBeenCalled();
    await expect(worker.start()).rejects.toThrow('stopped');
  } finally {
    create.mockRestore();
  }
});
it('reports a run-loop failure and still closes both owned connections', async () => {
  const loop = Promise.withResolvers<void>();
  const close = vi.fn(),
    connection = Connection.lazy();
  const clientClosed = vi.spyOn(connection, 'close');
  const create = vi.spyOn(Worker, 'create');
  let failed = false;
  create.mockResolvedValue({
    getState: () => (failed ? 'FAILED' : 'RUNNING'),
    run: () => loop.promise,
  } as unknown as Worker);
  try {
    const app = await Test.createTestingModule({
      imports: [
        TemporalModule.forRoot({ connection: () => connection }),
        TemporalModule.registerWorker({
          taskQueue: 'x',
          activities: { ok: () => 1 },
          connection: () => ({ close }) as unknown as NativeConnection,
        }),
      ],
    }).compile();
    await app.init();
    const worker = app.get<TemporalWorker>(getTemporalWorkerToken());
    const error = new Error('shutdown timeout');
    failed = true;
    loop.reject(error);
    await new Promise((resolve) => setImmediate(resolve));
    expect(worker.error).toBe(error);
    expect(worker.live).toBe(false);
    await expect(app.get(Lifecycle).onModuleDestroy()).rejects.toThrow(
      'Temporal shutdown failed',
    );
    await expect(worker.stop()).rejects.toBe(error);
    expect(close).toHaveBeenCalledTimes(1);
    expect(clientClosed).toHaveBeenCalledTimes(1);
  } finally {
    create.mockRestore();
  }
});
it('surfaces startup failure without polling', async () => {
  const close = vi.fn();
  const create = vi
    .spyOn(Worker, 'create')
    .mockRejectedValue(new Error('bundle rejected'));
  try {
    const app = await Test.createTestingModule({
      imports: [
        TemporalModule.forRoot({ client: false }),
        TemporalModule.registerWorker({
          taskQueue: 'x',
          activities: { ok: () => 1 },
          connection: () => ({ close }) as unknown as NativeConnection,
        }),
      ],
    }).compile();
    await expect(app.init()).rejects.toThrow(/bundle rejected/);
    expect(close).toHaveBeenCalledTimes(1);
  } finally {
    create.mockRestore();
  }
});

it('rejects request-scoped dependencies inherited by singleton activities', async () => {
  @Injectable({ scope: Scope.REQUEST })
  class RequestData {}
  @Injectable()
  @Activities()
  class Handler {
    constructor(readonly data: RequestData) {}
    @Activity() async run() {}
  }
  const app = await Test.createTestingModule({
    imports: [
      TemporalModule.forRoot({ client: false }),
      TemporalModule.registerWorker({ taskQueue: 'q' }),
    ],
    providers: [Handler, RequestData],
  }).compile();
  await expect(app.init()).rejects.toThrow(/singleton/);
});

it('passes async worker options through and rejects a moving worker name', async () => {
  await expect(
    Test.createTestingModule({
      imports: [
        TemporalModule.forRoot({ client: false }),
        TemporalModule.registerWorkerAsync({
          name: 'one',
          useFactory: () => ({ name: 'two', taskQueue: 'q' }),
        }),
      ],
    }).compile(),
  ).rejects.toThrow(/static registration/);
});
