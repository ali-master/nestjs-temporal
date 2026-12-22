import { SetMetadata } from '@nestjs/common';
import { MetadataScanner } from '@nestjs/core';
import {
  serviceHandler,
  type ServiceDefinition,
  type OperationMap,
  type ServiceHandlerFor,
} from 'nexus-rpc';
const serviceKey = Symbol('nexus'),
  operationKey = Symbol('operation');
export function NexusService<Ops extends OperationMap>(
  definition: ServiceDefinition<Ops>,
): ClassDecorator {
  return SetMetadata(serviceKey, definition);
}
export function NexusOperation(name?: string): MethodDecorator {
  return SetMetadata(operationKey, name ?? true);
}
export function nexusHandler(instance: object) {
  const definition: ServiceDefinition<OperationMap> = Reflect.getMetadata(
    serviceKey,
    instance.constructor,
  );
  if (!definition) throw Error('Missing Nexus service definition');
  const handlers: ServiceHandlerFor<OperationMap> = Object.create(null);
  for (const key of new MetadataScanner().getAllMethodNames(
    Object.getPrototypeOf(instance),
  )) {
    const fn = Reflect.get(instance, key);
    const op = Reflect.getMetadata(operationKey, fn);
    if (!op) continue;
    const name = op === true ? key : op;
    if (
      !Object.hasOwn(definition.operations, name) ||
      Object.hasOwn(handlers, name)
    )
      throw Error('Unknown or duplicate operation ' + name);
    handlers[name] = fn.bind(instance);
  }
  for (const key of Object.keys(definition.operations))
    if (!Object.hasOwn(handlers, key))
      throw Error('Missing Nexus operation ' + key);
  return serviceHandler(definition, handlers);
}
