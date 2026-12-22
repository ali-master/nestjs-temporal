import { Test } from '@nestjs/testing';
import {
  TemporalTenantModule,
  TemporalTenants,
  TemporalModule,
  TemporalWorkflow,
} from '../lib';
abstract class Job extends TemporalWorkflow<() => Promise<string>> {}
it('never falls back to another tenant', async () => {
  const app = await Test.createTestingModule({
    imports: [
      TemporalModule.forRoot({ name: 'east', namespace: 'east' }),
      TemporalModule.forRoot({ name: 'west', namespace: 'west' }),
      TemporalTenantModule.register({ a: 'east', b: 'west' }),
    ],
  }).compile();
  try {
    const tenants = app.get(TemporalTenants);
    expect(tenants.client('a').options.namespace).toBe('east');
    expect(tenants.client('b').options.namespace).toBe('west');
    expect(() => tenants.client('constructor')).toThrow('Unknown');
    expect(
      tenants.workflow('a', {
        workflow: Job,
        name: 'job',
        taskQueue: 'q',
        workflowId: 'j',
      }).workflowType,
    ).toBe('job');
  } finally {
    await app.close();
  }
});
