import { Context } from '@temporalio/activity';
import { ContextIdFactory, ModuleRef } from '@nestjs/core';
import { invokeActivity } from './pipeline';
import { Injectable, Scope, SetMetadata } from '@nestjs/common';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import { nonempty } from '../utils/options';

const group = Symbol('Temporal activities'),
  method = Symbol('Temporal activity');

/** Both selectors must match when supplied. Without selectors only the default worker matches. */
export interface ActivityScope {
  scope?: 'request';
  taskQueue?: string;
  worker?: string;
}

/** Mark a singleton provider for activity discovery. Also register it with Nest. */
export function Activities(scope: ActivityScope = {}): ClassDecorator {
  if (scope.taskQueue !== undefined)
    nonempty(scope.taskQueue, 'activity queue');
  if (scope.worker !== undefined) nonempty(scope.worker, 'activity worker');
  return SetMetadata(group, scope);
}

/** Expose this method using a stable wire name or its method name. */
export type ActivityPolicy = import('@temporalio/common').ActivityOptions & {
  name?: string;
};
const policy = Symbol('activity policy');
export function activityPolicies(target: Function) {
  const map: Record<string, ActivityPolicy> = Object.create(null);
  for (const key of new MetadataScanner().getAllMethodNames(target.prototype)) {
    const fn = target.prototype[key],
      options = Reflect.getMetadata(policy, fn);
    if (!options) continue;
    const { name = key, ...value } = options;
    if (!value.startToCloseTimeout && !value.scheduleToCloseTimeout)
      throw new Error('Specify activity timeout for ' + name);
    if (map[name]) throw new Error('Duplicate activity ' + name);
    map[name] = value;
  }
  return map;
}
export function Activity(input?: string | ActivityPolicy): MethodDecorator {
  const name = typeof input === 'object' ? input.name : input;
  if (typeof input === 'object') {
    const wire = name === undefined ? true : nonempty(name, 'activity name');
    return (_t, _k, d) => {
      Reflect.defineMetadata(method, wire, d.value!);
      Reflect.defineMetadata(policy, input, d.value!);
    };
  }
  return SetMetadata(
    method,
    name === undefined ? true : nonempty(name, 'activity name'),
  );
}

@Injectable()
export class ActivityExplorer {
  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly ref: ModuleRef,
  ) {}

  collect(worker: string, queue: string, plain?: object) {
    const map: Record<string, Function> = Object.create(null);

    function add(name: string, fn: Function) {
      nonempty(name, 'activity name');
      if (typeof fn !== 'function')
        throw new Error('Expected activity function on ' + queue);
      if (Object.hasOwn(map, name))
        throw new Error(
          'Duplicate activity ' +
            name +
            ' on worker ' +
            worker +
            ' (queue ' +
            queue +
            ')',
        );
      map[name] = fn;
    }

    for (const [name, fn] of Object.entries(plain ?? {})) add(name, fn);
    const seen = new Set<object>();
    for (const provider of this.discovery.getProviders()) {
      const instance = provider.instance;
      if (provider.isAlias || (instance && seen.has(instance))) continue;
      const type = instance?.constructor;
      const scope: ActivityScope | undefined =
        (typeof type === 'function' && Reflect.getMetadata(group, type)) ||
        (provider.metatype && Reflect.getMetadata(group, provider.metatype));
      if (!scope) continue;
      if (
        (scope.worker && scope.worker !== worker) ||
        (scope.taskQueue && scope.taskQueue !== queue) ||
        (!scope.taskQueue && !scope.worker && worker !== 'default')
      )
        continue;
      if (scope.scope === 'request') {
        if (
          provider.scope !== Scope.REQUEST ||
          !provider.metatype ||
          provider.token !== provider.metatype
        )
          throw Error('Register a request scoped activity class');
        const prototype = provider.metatype.prototype;
        for (const key of this.scanner.getAllMethodNames(prototype)) {
          const name = Reflect.getMetadata(method, prototype[key]);
          if (name)
            add(name === true ? key : name, async (...args: unknown[]) => {
              const id = ContextIdFactory.create();
              this.ref.registerRequestByContextId(Context.current().info, id);
              const target = await this.ref.resolve(provider.token, id, {
                strict: false,
              });
              return invokeActivity(this.ref, target, key, args, id);
            });
        }
        continue;
      }
      if (
        provider.scope === Scope.TRANSIENT ||
        provider.scope === Scope.REQUEST ||
        !provider.isDependencyTreeStatic() ||
        !instance
      )
        throw new Error(
          'Temporal activities require singleton providers: ' + provider.name,
        );
      seen.add(instance);
      for (const key of this.scanner.getAllMethodNames(
        Object.getPrototypeOf(instance),
      )) {
        const fn = instance[key];
        if (typeof fn !== 'function') continue;
        const name = Reflect.getMetadata(method, fn);
        if (name)
          add(name === true ? key : name, (...args: unknown[]) =>
            invokeActivity(this.ref, instance, key, args),
          );
      }
    }
    return map;
  }
}
