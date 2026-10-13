import type { Abstract, FactoryProvider } from '@nestjs/common';
import type {
  Client,
  Workflow,
  WorkflowHandleWithStartDetails,
  WorkflowResultType,
  WorkflowStartOptions,
} from '@temporalio/client';
import { getTemporalClientToken } from './decorators/inject';
import { nonempty } from './utils/options';

/** Extend this class to declare a typed Nest token for one workflow contract. */
export abstract class TemporalWorkflow<T extends Workflow> {
  /** Start an execution and return its native SDK handle. */
  abstract start(
    options: WorkflowStartOptions<T>,
  ): Promise<WorkflowHandleWithStartDetails<T>>;
  /** Start an execution and wait for its result. */
  abstract execute(
    options: WorkflowStartOptions<T>,
  ): Promise<WorkflowResultType<T>>;
}

/** Bind a module-local token to a workflow name on the selected Temporal client. */
export function provideWorkflow<T extends Workflow>(
  token: Abstract<TemporalWorkflow<T>>,
  workflowType: string,
  connectionName?: string,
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
      return {
        start: (options) => client.workflow.start<T>(workflowType, options),
        execute: (options) => client.workflow.execute<T>(workflowType, options),
      };
    },
  };
}
