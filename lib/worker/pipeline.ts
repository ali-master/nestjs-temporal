import {
  ForbiddenException,
  type CanActivate,
  type NestInterceptor,
  type PipeTransform,
  type ExceptionFilter,
  type Type,
} from '@nestjs/common';
import {
  GUARDS_METADATA,
  PIPES_METADATA,
  INTERCEPTORS_METADATA,
  EXCEPTION_FILTERS_METADATA,
  FILTER_CATCH_EXCEPTIONS,
} from '@nestjs/common/constants';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { ModuleRef } from '@nestjs/core';
import { defer, isObservable, lastValueFrom, mergeMap, of } from 'rxjs';
import { ApplicationFailure } from '@temporalio/client';
const fatal = Symbol('nonRetryable');
export const NonRetryable = (): ClassDecorator => (target) => {
  Reflect.defineMetadata(fatal, true, target);
};

export class TemporalSchemaPipe implements PipeTransform {
  constructor(
    private readonly schema: { parseAsync(value: unknown): Promise<unknown> },
  ) {}
  async transform(value: unknown) {
    try {
      return await this.schema.parseAsync(value);
    } catch {
      throw ApplicationFailure.nonRetryable(
        'Invalid activity input',
        'ValidationError',
      );
    }
  }
}
export async function invokeActivity(
  ref: ModuleRef,
  target: any,
  key: string,
  args: unknown[],
  contextId?: { id: number },
) {
  const fn = target[key],
    type = target.constructor;
  const ctx = new ExecutionContextHost(args, type, fn);
  ctx.setType('temporal');
  const components = <T>(metadata: string): Array<T | Type<T>> => [
    ...(Reflect.getMetadata(metadata, type) ?? []),
    ...(Reflect.getMetadata(metadata, fn) ?? []),
  ];
  async function resolve<T>(entry: T | Type<T>): Promise<T> {
    if (typeof entry !== 'function') return entry;
    const cls = entry as Type<T>;
    if (!refContains(cls)) return ref.create(cls, contextId);
    return ref.resolve(cls, contextId, { strict: false });
  }
  function refContains(cls: Type) {
    try {
      ref.introspect(cls);
      return true;
    } catch {
      return false;
    }
  }
  async function call() {
    const types = Reflect.getMetadata('design:paramtypes', target, key) ?? [];
    for (const entry of components<PipeTransform>(PIPES_METADATA)) {
      const pipe = await resolve(entry);
      for (let i = 0; i < args.length; i++)
        args[i] = await pipe.transform(args[i], {
          type: 'body',
          metatype: types[i],
          data: undefined,
        });
    }
    return fn.apply(target, args);
  }
  try {
    for (const guard of components<CanActivate>(GUARDS_METADATA)) {
      const active = (await resolve(guard)).canActivate(ctx);
      if (!(await (isObservable(active) ? lastValueFrom(active) : active)))
        throw new ForbiddenException();
    }
    const interceptors = components<NestInterceptor>(INTERCEPTORS_METADATA);
    const chain = (i: number): import('rxjs').Observable<unknown> =>
      i === interceptors.length
        ? defer(call)
        : defer(async () =>
            (await resolve(interceptors[i])).intercept(ctx, {
              handle: () => chain(i + 1),
            }),
          ).pipe(mergeMap((x) => (isObservable(x) ? x : of(x))));
    return await lastValueFrom(chain(0));
  } catch (error) {
    for (const entry of components<ExceptionFilter>(
      EXCEPTION_FILTERS_METADATA,
    ).reverse()) {
      const filter = await resolve(entry);
      const exceptions: Type[] =
        Reflect.getMetadata(FILTER_CATCH_EXCEPTIONS, filter.constructor) ?? [];
      if (!exceptions.length || exceptions.some((c) => error instanceof c)) {
        const result = await filter.catch(error, ctx);
        return isObservable(result) ? lastValueFrom(result) : result;
      }
    }
    if (error instanceof Error && Reflect.getMetadata(fatal, error.constructor))
      throw ApplicationFailure.nonRetryable(
        error.message,
        error.name === 'Error' ? error.constructor.name : error.name,
      );
    if (error instanceof ForbiddenException)
      throw ApplicationFailure.nonRetryable('Activity denied', 'Forbidden');
    throw error;
  }
}
