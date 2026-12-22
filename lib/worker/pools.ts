import { Injectable, Module } from '@nestjs/common';
import { ModuleRef, DiscoveryModule } from '@nestjs/core';
import { Lifecycle, LifecycleModule } from '../services/lifecycle';
import {
  optionsToken,
  workerManagerToken,
  getTemporalWorkerToken,
} from '../decorators/inject';
import { ActivityExplorer } from './activities';
import { TemporalWorker, type TemporalWorkerOptions } from './worker';
import { nonempty } from '../utils/options';
import { ActivityContextModule } from './context';

@Injectable()
export class TemporalWorkerManager {
  private readonly active = new Map<string, TemporalWorker>();
  constructor(
    private readonly ref: ModuleRef,
    private readonly lifecycle: Lifecycle,
    private readonly explorer: ActivityExplorer,
  ) {}
  get(name: string) {
    return this.active.get(name);
  }
  list() {
    return [...this.active.keys()];
  }
  async start(options: TemporalWorkerOptions & { name: string }) {
    const name = nonempty(options.name, 'worker');
    const worker = new TemporalWorker(
      name,
      this.ref.get(optionsToken(options.connectionName), { strict: false }),
      options,
      this.explorer,
    );
    this.lifecycle.register(getTemporalWorkerToken(name), worker);
    this.active.set(name, worker);
    try {
      await worker.start();
      return worker;
    } catch (error) {
      try {
        await this.stop(name);
      } catch (cleanup) {
        if (error !== cleanup)
          throw new AggregateError(
            [error, cleanup],
            'Failed to start and clean up worker',
          );
      }
      throw error;
    }
  }
  async stop(name: string) {
    const worker = this.get(name);
    if (!worker) return;
    try {
      await worker.stop();
    } finally {
      if (this.get(name) === worker) {
        this.active.delete(name);
        this.lifecycle.remove(getTemporalWorkerToken(name), worker);
      }
    }
  }
}
@Module({
  imports: [ActivityContextModule, LifecycleModule, DiscoveryModule],
  providers: [
    TemporalWorkerManager,
    ActivityExplorer,
    { provide: workerManagerToken, useExisting: TemporalWorkerManager },
  ],
  exports: [TemporalWorkerManager],
})
export class TemporalWorkerManagerModule {}
