import { Inject } from '@nestjs/common';
import { registration } from '../utils/options';

export const workerManagerToken = Symbol('TemporalWorkerManager');
/** Token shared by static registration, dynamic pools and Terminus. */
export const getTemporalWorkerToken = (name?: string) =>
  'Temporal:worker:' + registration(name);

/** Nest token for the official Client. */
export const getTemporalClientToken = (name?: string) =>
  'Temporal:client:' + registration(name);
/** Nest token for the gRPC client connection. */
export const getTemporalConnectionToken = (name?: string) =>
  'Temporal:connection:' + registration(name);
/** Inject the named or default SDK Client. */
export const InjectTemporalClient = (name?: string) =>
  Inject(getTemporalClientToken(name));
/** Inject the client connection, distinct from a native worker connection. */
export const InjectTemporalConnection = (name?: string) =>
  Inject(getTemporalConnectionToken(name));
export const optionsToken = (name?: string) =>
  'Temporal:options:' + registration(name);
