import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import {
  NativeConnection,
  type NativeConnectionOptions,
  Worker,
  type WorkerOptions,
} from '@temporalio/worker';
import type { Resource, TemporalOptions } from '../interfaces/options';
import { endpoint, nonempty, validateAuth } from '../utils/options';
import type { ActivityExplorer } from './activities';

/** Standard Worker options plus routing and connection ownership. */
export interface TemporalWorkerOptions extends Omit<
  WorkerOptions,
  'connection'
> {
  name?: string;
  connectionName?: string;
  connection?: Resource<NativeConnection>;
  nativeConnectionOptions?: Omit<NativeConnectionOptions, 'address'>;
}

/** Lifecycle and health of one worker pool. The SDK worker exists after bootstrap. */
export class TemporalWorker extends EventEmitter<{
  starting: [];
  started: [];
  failed: [unknown];
  stopping: [];
  stopped: [];
}> {
  private native?: NativeConnection;
  private owned = false;
  private pending?: Promise<void>;
  private running?: Promise<void>;
  private stopping?: Promise<void>;
  private sdk?: Worker;
  private failure?: unknown;

  constructor(
    private readonly name: string,
    private readonly root: TemporalOptions,
    private readonly options: TemporalWorkerOptions,
    private readonly explorer: ActivityExplorer,
  ) {
    super();
  }

  /** Live SDK instance for diagnostics. */
  get worker() {
    return this.sdk;
  }

  /** The original run-loop error, if any. */
  get error() {
    return this.failure;
  }

  /** A running loop can still be waiting for its first poll. */
  get live() {
    return this.sdk?.getState() === 'RUNNING' && !this.failure;
  }

  /** Snapshot of outstanding polls. A fully occupied worker may have none. */
  get ready() {
    const s = this.sdk?.getStatus();
    return (
      this.live &&
      !!(s?.hasOutstandingWorkflowPoll || s?.hasOutstandingActivityPoll)
    );
  }

  /** Called by the module during application bootstrap. */
  start() {
    if (this.stopping)
      return Promise.reject(new Error('Temporal worker already stopped'));
    return (this.pending ??= this.open()
      .then(() => {
        this.emit('started');
      })
      .catch((e) => {
        if (!this.failure) this.emit('failed', e);
        throw e;
      }));
  }

  private async open() {
    this.emit('starting');
    const {
      name: _name,
      connectionName: _connectionName,
      connection,
      nativeConnectionOptions,
      ...options
    } = this.options;
    nonempty(options.taskQueue, 'task queue');
    if (options.namespace !== undefined)
      nonempty(options.namespace, 'worker namespace');
    if (options.workflowsPath !== undefined)
      nonempty(options.workflowsPath, 'workflowsPath');
    if (options.workflowsPath && options.workflowBundle)
      throw new Error('Choose workflowsPath or workflowBundle');
    const activities = this.explorer.collect(
      this.name,
      options.taskQueue,
      options.activities,
    );
    if (
      !options.workflowsPath &&
      !options.workflowBundle &&
      !Object.keys(activities).length &&
      !options.nexusServices?.length
    )
      throw new Error(
        'No workflows, activities or Nexus services for worker ' + this.name,
      );
    if (connection && nativeConnectionOptions)
      throw new Error('Choose connection or nativeConnectionOptions');
    const shared = endpoint(this.root);
    const params = {
      ...shared,
      ...nativeConnectionOptions,
      metadata: { ...shared.metadata, ...nativeConnectionOptions?.metadata },
    };
    if (!connection) validateAuth(params);
    this.owned = !connection || typeof connection === 'function';
    this.native =
      typeof connection === 'function'
        ? await connection()
        : (connection ?? (await NativeConnection.connect(params)));
    this.sdk = await Worker.create({
      ...options,
      namespace: options.namespace ?? this.root.namespace,
      activities,
      connection: this.native,
    });
    this.running = this.sdk.run().catch((error: unknown) => {
      this.failure = error ?? new Error('Temporal worker failed');
      this.emit('failed', this.failure);
      Logger.error(
        'Worker ' +
          this.name +
          ' failed. Inspect TemporalWorker.error in a protected diagnostic context.',
        'Temporal',
      );
    });
    await new Promise<void>((resolve) => setImmediate(resolve));
    if (this.failure) throw this.failure;
    if (!this.live) throw new Error('Worker failed to start: ' + this.name);
  }

  /** Drain before releasing the owned native connection. Safe to repeat. */
  stop() {
    return (this.stopping ??= this.drain());
  }

  private async drain() {
    this.emit('stopping');
    await this.pending?.catch(() => undefined);
    try {
      if (this.sdk?.getState() === 'RUNNING') this.sdk.shutdown();
      await this.running;
      if (this.failure) throw this.failure;
    } finally {
      if (this.owned) await this.native?.close();
      this.emit('stopped');
    }
  }
}
