import { Injectable, Module } from '@nestjs/common';

interface ManagedWorker {
  start(): Promise<void>;

  stop(): Promise<void>;
}

@Injectable()
export class Lifecycle {
  private readonly names = new Set<string>();
  private readonly connections = new Set<{ close(): Promise<void> }>();
  private readonly workers: ManagedWorker[] = [];
  private starting?: Promise<void>;
  private closing?: Promise<void>;

  remove(key: string, worker: ManagedWorker) {
    const i = this.workers.indexOf(worker);
    if (i >= 0) {
      this.workers.splice(i, 1);
      this.names.delete(key);
    }
  }
  register(key: string, worker?: ManagedWorker) {
    if (this.closing) throw new Error('Temporal is closing');
    if (this.names.has(key))
      throw new Error('Duplicate Temporal registration ' + key);
    this.names.add(key);
    if (worker) this.workers.push(worker);
  }

  own<T extends { close(): Promise<void> }>(connection: T) {
    this.connections.add(connection);
    return connection;
  }

  onApplicationBootstrap() {
    return (this.starting ??= this.boot());
  }

  private async boot() {
    try {
      for (const worker of this.workers) {
        if (this.closing) break;
        await worker.start();
      }
    } catch (error) {
      try {
        await this.onModuleDestroy();
      } catch (cleanup) {
        throw new AggregateError(
          [error, cleanup],
          'Temporal bootstrap and rollback failed',
        );
      }
      throw error;
    }
  }

  onModuleDestroy() {
    return (this.closing ??= this.close());
  }

  private async close() {
    const errors: unknown[] = [];
    for (const worker of [...this.workers].reverse()) {
      try {
        await worker.stop();
      } catch (error) {
        errors.push(error);
      }
    }
    for (const connection of this.connections) {
      try {
        await connection.close();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(errors, 'Temporal shutdown failed');
  }
}

@Module({ providers: [Lifecycle], exports: [Lifecycle] })
export class LifecycleModule {}
