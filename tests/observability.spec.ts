import {
  TemporalObservability,
  TemporalObservabilityModule,
} from '../lib/observability';
import { Test } from '@nestjs/testing';
import { MockActivityEnvironment } from '@temporalio/testing';
import { vi } from 'vitest';
it('reports retries, errors and latency without payload labels', async () => {
  const log = vi.fn();
  const app = await Test.createTestingModule({
    imports: [
      TemporalObservabilityModule.forRoot({
        metrics: true,
        logger: { log, warn: log, error: log },
      }),
    ],
  }).compile();
  try {
    const obs = app.get(TemporalObservability);
    const env = new MockActivityEnvironment(
      { attempt: 2, activityType: 'charge' },
      { interceptors: obs.worker.interceptors!.activity },
    );
    await expect(
      env.run(async () => {
        throw Error('secret');
      }),
    ).rejects.toThrow();
    const metrics = await obs.registry.metrics();
    expect(metrics).toContain('temporal_activity_seconds_count');
    expect(metrics).toContain('retry="true"');
    expect(metrics).toContain('result="failure"');
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret');
    expect(() => obs.withCorrelationId('bad input', () => 1)).toThrow();
    log.mockImplementation(() => {
      throw Error('logger failure');
    });
    expect(await env.run(async () => 'accepted')).toBe('accepted');
  } finally {
    await app.close();
  }
});
