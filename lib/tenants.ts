import { Module, type DynamicModule } from '@nestjs/common';
import type { Client, Workflow } from '@temporalio/client';
import { getTemporalClientToken } from './decorators/inject';
import { provideWorkflow, type WorkflowFeature } from './workflow.provider';
import { nonempty } from './utils/options';

export class TemporalTenants {
  constructor(private readonly clients: ReadonlyMap<string, Client>) {}
  client(tenant: string) {
    const client = this.clients.get(tenant);
    if (!client) throw Error('Unknown or disabled Temporal tenant');
    return client;
  }
  workflow<T extends Workflow>(
    tenant: string,
    f: Omit<WorkflowFeature<T>, 'connectionName'>,
  ) {
    const selected = this.client(tenant);
    nonempty(f.taskQueue, 'task queue');
    return provideWorkflow<T>(f.workflow, f.name, undefined, f).useFactory(
      selected,
    ) as import('./workflow.provider').TemporalWorkflow<T>;
  }
}
@Module({})
export class TemporalTenantModule {
  static register(routes: Readonly<Record<string, string>>): DynamicModule {
    const entries = Object.entries(routes);
    for (const [key, name] of entries) {
      nonempty(key, 'tenant');
      nonempty(name, 'connection name');
    }
    return {
      module: TemporalTenantModule,
      providers: [
        {
          provide: TemporalTenants,
          inject: entries.map(([, name]) => getTemporalClientToken(name)),
          useFactory: (...clients: Client[]) =>
            new TemporalTenants(
              new Map(entries.map(([tenant], i) => [tenant, clients[i]])),
            ),
        },
      ],
      exports: [TemporalTenants],
    };
  }
}
