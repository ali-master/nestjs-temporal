import { ActivityContextModule } from './context';
export { TemporalActivityContext } from './context';
import { type DynamicModule, Inject, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { TemporalModule as ClientModule } from '../temporal.module';
import { optionsToken } from '../decorators/inject';
import { Lifecycle, LifecycleModule } from '../services/lifecycle';
import type { AsyncOptions, TemporalOptions } from '../interfaces/options';
import { providers, registration } from '../utils/options';
import { ActivityExplorer } from './activities';
import { TemporalWorker, type TemporalWorkerOptions } from './worker';

export {
  Activities,
  Activity,
  activityPolicies,
  type ActivityPolicy,
  type ActivityScope,
} from './activities';
export { TemporalWorker, type TemporalWorkerOptions } from './worker';

/** Token for the managed worker, independent of the client name. */
export const getTemporalWorkerToken = (name?: string) =>
  'Temporal:worker:' + registration(name);
/** Inject a worker to read health and run-loop failures. */
export const InjectTemporalWorker = (name?: string) =>
  Inject(getTemporalWorkerToken(name));

/** The worker entry point adds worker registration to the client module. */
@Module({})
export class TemporalModule extends ClientModule {
  /** Register an independent pool against a named or default root. */
  static registerWorker(options: TemporalWorkerOptions): DynamicModule {
    return this.registerWorkerAsync({
      name: options.name,
      connectionName: options.connectionName,
      useFactory: () => options,
    });
  }

  /** Resolve worker settings through Nest DI. Routing names must be static. */
  static registerWorkerAsync(
    options: AsyncOptions<TemporalWorkerOptions> & { connectionName?: string },
  ): DynamicModule {
    const raw = Symbol('WorkerOptions'),
      token = getTemporalWorkerToken(options.name);
    return {
      module: TemporalModule,
      imports: [
        LifecycleModule,
        ActivityContextModule,
        DiscoveryModule,
        ...(options.imports ?? []),
      ],
      providers: [
        ActivityExplorer,
        ...providers(raw, options),
        {
          provide: token,
          inject: [
            raw,
            optionsToken(options.connectionName),
            Lifecycle,
            ActivityExplorer,
          ],
          useFactory: (
            o: TemporalWorkerOptions,
            root: TemporalOptions,
            life: Lifecycle,
            explorer: ActivityExplorer,
          ) => {
            if (
              (o.name !== undefined &&
                getTemporalWorkerToken(o.name) !== token) ||
              (o.connectionName !== undefined &&
                optionsToken(o.connectionName) !==
                  optionsToken(options.connectionName))
            )
              throw new Error('Worker names must match static registration');
            const worker = new TemporalWorker(
              registration(options.name),
              root,
              o,
              explorer,
            );
            life.register(token, worker);
            return worker;
          },
        },
      ],
      exports: [token],
    };
  }
}
export { NonRetryable, TemporalSchemaPipe } from './pipeline';
export * from './pools';
