export { Client, Connection } from '@temporalio/client';
export { TemporalModule } from './temporal.module';
export {
  getTemporalClientToken,
  getTemporalConnectionToken,
  InjectTemporalClient,
  InjectTemporalConnection,
} from './decorators/inject';
export type {
  TemporalOptions,
  AsyncOptions,
  OptionsFactory,
  Resource,
} from './interfaces/options';
export {
  TemporalWorkflow,
  provideWorkflow,
  type WorkflowFeature,
} from './workflow.provider';
export * from './schedules';
export * from './tenants';
export * from './deployments';
export * from './completion';
export * from './attributes';
