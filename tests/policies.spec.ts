import { Activity, activityPolicies } from '../lib/worker';
it('extracts retry options under the wire name', () => {
  class Jobs {
    @Activity({
      name: 'send',
      startToCloseTimeout: '30s',
      retry: { maximumAttempts: 5 },
    })
    run() {}
    @Activity() noop() {}
  }
  expect(activityPolicies(Jobs)).toEqual({
    send: { startToCloseTimeout: '30s', retry: { maximumAttempts: 5 } },
  });
  class Bad {
    @Activity({ retry: {} }) run() {}
  }
  expect(() => activityPolicies(Bad)).toThrow('timeout');
});
