import {
  Module,
  type DynamicModule,
  Logger,
  type LoggerService,
} from '@nestjs/common';
import { context, propagation, trace } from '@opentelemetry/api';
import {
  OpenTelemetryPlugin,
  type OpenTelemetryPluginOptions,
} from '@temporalio/interceptors-opentelemetry';
import { Registry, Counter, Histogram } from 'prom-client';
import type { ClientOptions } from '@temporalio/client';
import type { WorkerOptions } from '@temporalio/worker';
export interface ObservabilityOptions {
  tracing?: OpenTelemetryPluginOptions;
  metrics?: boolean;
  logger?: boolean | LoggerService;
}
export class TemporalObservability {
  readonly registry = new Registry();
  readonly client: Pick<ClientOptions, 'plugins'>;
  readonly worker: Pick<WorkerOptions, 'plugins' | 'interceptors'>;
  private readonly duration = new Histogram({
    name: 'temporal_activity_seconds',
    help: 'Activity duration',
    labelNames: ['activity'],
    registers: [this.registry],
  });
  private readonly attempts = new Counter({
    name: 'temporal_activity_attempts_total',
    help: 'Activity calls by result and retry',
    labelNames: ['activity', 'result', 'retry'],
    registers: [this.registry],
  });
  get correlationId() {
    return propagation.getBaggage(context.active())?.getEntry('correlation-id')
      ?.value;
  }
  withCorrelationId<T>(id: string, fn: () => T) {
    if (!/^[a-zA-Z0-9._-]{1,128}$/.test(id))
      throw Error('Invalid correlation ID');
    const ctx = context.active();
    const baggage = (
      propagation.getBaggage(ctx) ?? propagation.createBaggage()
    ).setEntry('correlation-id', { value: id });
    return context.with(propagation.setBaggage(ctx, baggage), fn);
  }
  constructor(options: ObservabilityOptions = {}) {
    const plugins = options.tracing
      ? [new OpenTelemetryPlugin(options.tracing)]
      : [];
    const logger =
      options.logger === true ? new Logger('Temporal') : options.logger;
    this.client = { plugins };
    const activity: NonNullable<WorkerOptions['interceptors']>['activity'] = [
      (ctx) => ({
        inbound: {
          execute: async (input, next) => {
            const { activityType: activity, attempt } = ctx.info;
            const end = options.metrics
              ? this.duration.startTimer({ activity })
              : undefined;
            let result = 'failure';
            try {
              const value = await next(input);
              result = 'success';
              return value;
            } finally {
              end?.();
              if (options.metrics)
                this.attempts.inc({
                  activity,
                  result,
                  retry: String(attempt > 1),
                });
              if (logger) {
                try {
                  logger.log({
                    activity,
                    attempt,
                    result,
                    correlationId: this.correlationId,
                    traceId: trace.getActiveSpan()?.spanContext().traceId,
                  });
                } catch {
                  Logger.error('Activity logger failed', 'Temporal');
                }
              }
            }
          },
        },
      }),
    ];
    // The SDK appends its tracing interceptor. Install logging inside its active span.
    this.worker = options.tracing
      ? {
          plugins: [
            ...plugins,
            {
              name: 'NestTemporalActivityObserver',
              configureWorker(config) {
                const interceptors = config.interceptors;
                return {
                  ...config,
                  interceptors: {
                    ...interceptors,
                    activity: [...(interceptors?.activity ?? []), ...activity],
                  },
                };
              },
            },
          ],
        }
      : { plugins, interceptors: { activity } };
  }
}
@Module({})
export class TemporalObservabilityModule {
  static forRoot(options: ObservabilityOptions = {}): DynamicModule {
    return {
      module: TemporalObservabilityModule,
      global: true,
      providers: [
        {
          provide: TemporalObservability,
          useFactory: () => new TemporalObservability(options),
        },
      ],
      exports: [TemporalObservability],
    };
  }
}
