import type { PayloadCodec } from '@temporalio/common';
import type { ClientOptions } from '@temporalio/client';
import type { WorkerOptions } from '@temporalio/worker';

/** In-process demo counters. Never record payload values, headers or workflow IDs. */
export function diagnostics() {
  const counters = { starts: 0, activities: 0, decoded: 0, configured: 0 };
  const codec: PayloadCodec = {
    async encode(payloads) {
      return payloads.map((p) => ({
        ...p,
        metadata: { ...p.metadata, 'demo-format': Uint8Array.of(1) },
      }));
    },
    async decode(payloads) {
      for (const p of payloads)
        if (p.metadata?.['demo-format']?.[0] === 1) counters.decoded++;
      return payloads;
    },
  };
  const dataConverter = { payloadCodecs: [codec] };
  const client: ClientOptions = {
    dataConverter,
    interceptors: {
      workflow: [
        {
          startWithDetails(input, next) {
            counters.starts++;
            return next(input);
          },
        },
      ],
    },
  };
  const worker: Pick<
    WorkerOptions,
    'dataConverter' | 'interceptors' | 'plugins'
  > = {
    dataConverter,
    plugins: [
      {
        name: 'sample',
        configureWorker(options) {
          counters.configured++;
          return options;
        },
      },
    ],
    interceptors: {
      activity: [
        () => ({
          inbound: {
            execute(input, next) {
              counters.activities++;
              return next(input);
            },
          },
        }),
      ],
    },
  };
  return { client, worker, counters };
}
