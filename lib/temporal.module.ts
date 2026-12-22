import { type DynamicModule, Module } from '@nestjs/common';
import { Client, Connection } from '@temporalio/client';
import {
  getTemporalClientToken,
  getTemporalConnectionToken,
  optionsToken,
} from './decorators/inject';
import type { AsyncOptions, TemporalOptions } from './interfaces/options';
import { Lifecycle, LifecycleModule } from './services/lifecycle';
import { provideWorkflow, type WorkflowFeature } from './workflow.provider';
import { nonempty, endpoint, providers, validateAuth } from './utils/options';

/** One global configuration per connection name in this Nest application. */
@Module({})
export class TemporalModule {
  static forFeature<
    T extends readonly import('@temporalio/client').Workflow[],
  >(features: { [K in keyof T]: WorkflowFeature<T[K]> }): DynamicModule {
    const tokens = new Set();
    const bindings = features.map((f) => {
      if (tokens.has(f.workflow)) throw new Error('Duplicate workflow token');
      tokens.add(f.workflow);
      nonempty(f.taskQueue, 'task queue');
      if (typeof f.workflowId !== 'function')
        nonempty(f.workflowId, 'workflow id');
      return provideWorkflow(f.workflow, f.name, f.connectionName, f);
    });
    return {
      module: TemporalModule,
      providers: bindings,
      exports: bindings.map((p) => p.provide),
    };
  }
  /** Register a producer, or shared defaults with client disabled. */
  static forRoot(options: TemporalOptions = {}): DynamicModule {
    return this.forRootAsync({ name: options.name, useFactory: () => options });
  }

  /** Resolve configuration from imported Nest providers. */
  static forRootAsync(options: AsyncOptions<TemporalOptions>): DynamicModule {
    const raw = Symbol('TemporalOptions'),
      config = optionsToken(options.name),
      connection = getTemporalConnectionToken(options.name),
      client = getTemporalClientToken(options.name);
    return {
      module: TemporalModule,
      global: true,
      imports: [LifecycleModule, ...(options.imports ?? [])],
      providers: [
        ...providers(raw, options),
        {
          provide: config,
          inject: [raw, Lifecycle],
          useFactory: (o: TemporalOptions, life: Lifecycle) => {
            if (o.name !== undefined && optionsToken(o.name) !== config)
              throw new Error('Temporal name must match static registration');
            endpoint(o);
            life.register(config);
            return o;
          },
        },
        {
          provide: connection,
          inject: [config, Lifecycle],
          useFactory: async (o: TemporalOptions, life: Lifecycle) => {
            if (o.client === false) {
              if (o.connection || o.connectionOptions)
                throw new Error(
                  'Client connection supplied for disabled client',
                );
              return null;
            }
            if (o.connection) {
              if (o.connectionOptions)
                throw new Error('Choose connection or connectionOptions');
              return typeof o.connection === 'function'
                ? life.own(await o.connection())
                : o.connection;
            }
            const shared = endpoint(o);
            const params = {
              ...shared,
              ...o.connectionOptions,
              metadata: {
                ...shared.metadata,
                ...o.connectionOptions?.metadata,
              },
            };
            validateAuth(params);
            return life.own(Connection.lazy(params));
          },
        },
        {
          provide: client,
          inject: [config, connection],
          useFactory: (o: TemporalOptions, c: Connection | null) =>
            c &&
            new Client({
              ...o.client,
              connection: c,
              ...(o.namespace !== undefined ? { namespace: o.namespace } : {}),
            }),
        },
      ],
      exports: [config, client, connection],
    };
  }
}
