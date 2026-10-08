import type { FactoryProvider, ModuleMetadata, Type } from '@nestjs/common';
import type {
  ClientOptions,
  Connection,
  ConnectionOptions,
} from '@temporalio/client';

/** Instances are borrowed. A factory transfers ownership to this application. */
export type Resource<T> = T | (() => T | Promise<T>);

/** Defaults shared by the client and the workers referencing this registration. */
export interface TemporalOptions extends Pick<
  ConnectionOptions,
  'address' | 'tls' | 'metadata'
> {
  name?: string;
  host?: string;
  port?: number;
  namespace?: string;
  apiKey?: string;
  connection?: Resource<Connection>;
  connectionOptions?: Omit<ConnectionOptions, 'address'>;
  /** Set false for a worker-only process. */
  client?: false | Omit<ClientOptions, 'connection' | 'namespace'>;
}

/** Class or existing provider used by an asynchronous registration. */
export interface OptionsFactory<T> {
  createTemporalOptions(): T | Promise<T>;
}

/** Registration names are static so Nest can resolve tokens before the factory runs. */
export type AsyncOptions<T> = Pick<ModuleMetadata, 'imports'> & {
  name?: string;
} & (
    | {
        useFactory: (...args: any[]) => T | Promise<T>;
        inject?: FactoryProvider['inject'];
      }
    | { useClass: Type<OptionsFactory<T>> }
    | { useExisting: Type<OptionsFactory<T>> | string | symbol }
  );
