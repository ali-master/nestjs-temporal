import { Test } from '@nestjs/testing';
import { TemporalWorkflow } from '../lib';
import {
  TemporalTestingModule,
  TemporalMockService,
  temporalMatchers,
} from '../lib/testing';
import { Context } from '@temporalio/activity';
abstract class Job extends TemporalWorkflow<(x: number) => Promise<string>> {}
it('isolates workflow mocks and runs activities with context without a server', async () => {
  const app = await Test.createTestingModule({
    imports: [TemporalTestingModule.forRoot({ workflows: [Job] })],
  }).compile();
  try {
    const s = app.get(TemporalMockService),
      j = app.get(Job);
    const mock = s
      .mockWorkflow(Job)
      .resolve('ok')
      .onQuery('q', () => 42)
      .onSignal('s', () => true)
      .onUpdate('u', () => 1);
    expect(await j.execute(1)).toBe('ok');
    expect(await j.query('id', 'q')).toBe(42);
    await j.signal('id', 's');
    expect(mock.signals).toHaveLength(1);
    expect(await j.update('id', 'u')).toBe(1);
    expect(temporalMatchers.toHaveStartedWorkflow(s, Job).pass).toBe(true);
    expect(
      await s
        .mockActivity('a', () => Context.current().info.attempt)
        .runActivity('a'),
    ).toBe(1);
    mock.reject(Error('failed'));
    await expect(j.execute(1)).rejects.toThrow('failed');
  } finally {
    await app.close();
  }
});
