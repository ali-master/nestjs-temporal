import type { Abstract, FactoryProvider } from '@nestjs/common';
import {
  WithStartWorkflowOperation,
  type WorkflowSignalWithStartOptions,
  type Client,
  type Workflow,
  type WorkflowStartOptions,
  type WorkflowHandleWithStartDetails,
  type WorkflowResultType,
  type WorkflowUpdateOptions,
} from '@temporalio/client';
import type {
  WithWorkflowArgs,
  QueryDefinition,
  SignalDefinition,
  UpdateDefinition,
} from '@temporalio/common';
import { getTemporalClientToken } from './decorators/inject';
import { nonempty } from './utils/options';

export interface WorkflowFeature<T extends Workflow> {
  workflow: Abstract<TemporalWorkflow<T>>;
  name: string;
  connectionName?: string;
  taskQueue: string;
  workflowId: string | ((...args: Parameters<T>) => string);
  defaults?: Omit<WorkflowStartOptions<T>, 'workflowId' | 'taskQueue' | 'args'>;
  workflowExecutionTimeout?: WorkflowStartOptions<T>['workflowExecutionTimeout'];
}

export abstract class TemporalWorkflow<T extends Workflow> {
  get workflowType() {
    return this.name;
  }
  constructor(
    private readonly client: Client,
    private readonly name: string,
    private readonly feature?: WorkflowFeature<T>,
  ) {}
  private options(input: unknown[]): WorkflowStartOptions<T> {
    const first = input[0];
    if (
      !this.feature ||
      (input.length === 1 &&
        first &&
        typeof first === 'object' &&
        'taskQueue' in first &&
        'workflowId' in first)
    ) {
      const opts = first as WorkflowStartOptions<T>;
      if (!opts?.taskQueue || !opts.workflowId)
        throw new Error('Provide workflow options or configure forFeature');
      return opts;
    }
    const { defaults, workflowId, taskQueue, workflowExecutionTimeout } =
      this.feature;
    const args = input as Parameters<T>;
    return {
      ...defaults,
      ...(workflowExecutionTimeout !== undefined
        ? { workflowExecutionTimeout }
        : {}),
      taskQueue,
      args,
      workflowId: nonempty(
        typeof workflowId === 'function' ? workflowId(...args) : workflowId,
        'workflow id',
      ),
    } as unknown as WorkflowStartOptions<T>;
  }
  start(...args: Parameters<T>): Promise<WorkflowHandleWithStartDetails<T>>;
  start(
    options: WorkflowStartOptions<T>,
  ): Promise<WorkflowHandleWithStartDetails<T>>;
  start(...args: unknown[]) {
    return this.client.workflow.start<T>(this.name, this.options(args));
  }
  execute(...args: Parameters<T>): Promise<WorkflowResultType<T>>;
  execute(options: WorkflowStartOptions<T>): Promise<WorkflowResultType<T>>;
  execute(...args: unknown[]) {
    return this.client.workflow.execute<T>(this.name, this.options(args));
  }
  getHandle(id: string, runId?: string) {
    return this.client.workflow.getHandle<T>(
      nonempty(id, 'workflow id'),
      runId,
    );
  }
  query<R, A extends unknown[]>(
    id: string,
    def: QueryDefinition<R, A> | string,
    ...args: A
  ) {
    return this.getHandle(id).query<R, A>(def, ...args);
  }
  signal<A extends unknown[]>(
    id: string,
    def: SignalDefinition<A> | string,
    ...args: A
  ) {
    return this.getHandle(id).signal<A>(def, ...args);
  }
  async update<R, A extends unknown[]>(
    id: string,
    def: UpdateDefinition<R, A> | string,
    ...args: A
  ): Promise<R> {
    const h = await this.getHandle(id).startUpdate<R, any>(def, {
      args,
      waitForStage: 'ACCEPTED',
    });
    return h.result();
  }
  result(id: string) {
    return this.getHandle(id).result();
  }
  describe(id: string) {
    return this.getHandle(id).describe();
  }
  cancel(id: string) {
    return this.getHandle(id).cancel();
  }
  terminate(id: string, reason?: string) {
    return this.getHandle(id).terminate(reason);
  }
  signalWithStart<A extends unknown[]>(
    options: WithWorkflowArgs<T, WorkflowSignalWithStartOptions<A>>,
  ) {
    return this.client.workflow.signalWithStart<T, A>(this.name, options);
  }
  startUpdateWithStart<R, A extends unknown[]>(
    def: UpdateDefinition<R, A> | string,
    start: WithStartWorkflowOperation<T>['options'],
    update: WorkflowUpdateOptions & { args: A },
  ) {
    return this.client.workflow.startUpdateWithStart<T, R, A>(def, {
      ...update,
      waitForStage: 'ACCEPTED',
      startWorkflowOperation: new WithStartWorkflowOperation<T>(
        this.name,
        start,
      ),
    });
  }
}
class BoundWorkflow<T extends Workflow> extends TemporalWorkflow<T> {}

export function provideWorkflow<T extends Workflow>(
  token: Abstract<TemporalWorkflow<T>>,
  workflowType: string,
  connectionName?: string,
  feature?: WorkflowFeature<T>,
): FactoryProvider<TemporalWorkflow<T>> {
  nonempty(workflowType, 'workflow type');
  return {
    provide: token,
    inject: [getTemporalClientToken(connectionName)],
    useFactory: (client: Client | null) => {
      if (!client)
        throw new Error(
          'Workflow ' + workflowType + ' requires an enabled Temporal client',
        );
      return new BoundWorkflow(client, workflowType, feature);
    },
  };
}
