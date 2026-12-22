import { Test } from '@nestjs/testing';
import {
  UsePipes,
  UseGuards,
  UseInterceptors,
  UseFilters,
  Catch,
  Injectable,
} from '@nestjs/common';
import { map } from 'rxjs';
import {
  Activity,
  Activities,
  TemporalModule,
  NonRetryable,
  TemporalSchemaPipe,
} from '../lib/worker';
import { ActivityExplorer } from '../lib/worker/activities';
@NonRetryable()
class Declined extends Error {}
@Injectable()
class Flag {
  enabled = true;
}
@Injectable()
class Guard {
  constructor(private flag: Flag) {}
  canActivate() {
    return this.flag.enabled;
  }
}
@Catch(TypeError)
class Rescue {
  catch() {
    return 'caught';
  }
}
@Activities()
@UseGuards(Guard)
class Jobs {
  @Activity()
  @UseInterceptors({
    intercept: (ctx, next) =>
      next.handle().pipe(map((x) => x + ':' + ctx.getType())),
  })
  @UsePipes({ transform: (x) => x.trim() })
  async trim(v: string) {
    return v;
  }
  @Activity() @UseFilters(Rescue) fail() {
    throw new TypeError();
  }
  @Activity() stop() {
    throw new Declined('bad');
  }
}
it('runs Nest enhancers and maps permanent errors', async () => {
  const app = await Test.createTestingModule({
    imports: [
      TemporalModule.forRoot({ client: false }),
      TemporalModule.registerWorker({ taskQueue: 'q' }),
    ],
    providers: [Jobs, Guard, Flag],
  }).compile();
  try {
    const jobs = app.get(ActivityExplorer).collect('default', 'q');
    expect(await jobs.trim(' a ')).toBe('a:temporal');
    expect(await jobs.fail()).toBe('caught');
    await expect(jobs.stop()).rejects.toMatchObject({
      nonRetryable: true,
      type: 'Declined',
    });
    app.get(Flag).enabled = false;
    await expect(jobs.trim('ok')).rejects.toMatchObject({ type: 'Forbidden' });
    await expect(
      new TemporalSchemaPipe({
        parseAsync: async () => {
          throw Error();
        },
      }).transform(1),
    ).rejects.toMatchObject({ nonRetryable: true });
  } finally {
    await app.close();
  }
});
