import { Test } from '@nestjs/testing';
import { TemporalHealthIndicator, TemporalHealthModule } from '../lib/health';
import { getTemporalWorkerToken } from '../lib/worker';
import { getTemporalClientToken } from '../lib';
it('reports connection loss without exposing failures and separates polling', async () => {
  const app = await Test.createTestingModule({
    imports: [TemporalHealthModule],
    providers: [
      {
        provide: getTemporalWorkerToken('q'),
        useValue: { live: true, ready: false },
      },
      {
        provide: getTemporalClientToken(),
        useValue: {
          connection: {
            withDeadline() {
              throw Error('secret');
            },
          },
        },
      },
    ],
  }).compile();
  try {
    const h = app.get(TemporalHealthIndicator);
    expect(await h.checkWorker('q', 'live')).toMatchObject({
      live: { status: 'up' },
    });
    expect(await h.checkWorker('q', 'ready', true)).toMatchObject({
      ready: { status: 'down' },
    });
    expect(await h.checkConnection('rpc')).toEqual({
      rpc: { status: 'down', reason: 'namespace unavailable' },
    });
  } finally {
    await app.close();
  }
});
