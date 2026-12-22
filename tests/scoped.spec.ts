import { Test } from '@nestjs/testing';
import { Injectable, Scope, Inject } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { MockActivityEnvironment } from '@temporalio/testing';
import { TemporalModule, Activity, Activities } from '../lib/worker';
import { ActivityExplorer } from '../lib/worker/activities';
@Activities({ scope: 'request' })
@Injectable({ scope: Scope.REQUEST })
class RequestJob {
  count = 0;
  constructor(@Inject(REQUEST) private req: { activityId: string }) {}
  @Activity() async run() {
    return [this.req.activityId, ++this.count];
  }
}
it('resolves independent activity request graphs', async () => {
  const app = await Test.createTestingModule({
    imports: [
      TemporalModule.forRoot({ client: false }),
      TemporalModule.registerWorker({ taskQueue: 'q' }),
    ],
    providers: [RequestJob],
  }).compile();
  try {
    const jobs = app.get(ActivityExplorer).collect('default', 'q');
    const results = await Promise.all(
      ['a', 'b'].map((activityId) =>
        new MockActivityEnvironment({ activityId }).run(async () => jobs.run()),
      ),
    );
    expect(results).toEqual([
      ['a', 1],
      ['b', 1],
    ]);
  } finally {
    await app.close();
  }
});
