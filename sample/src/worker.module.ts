import { Injectable, Module } from '@nestjs/common';
import type { GreetingActivities } from './contracts';
import {
  Activities,
  Activity,
  TemporalModule,
} from '@usex/nestjs-temporal/worker';

@Injectable()
class Formatter {
  format(name: string) {
    return 'Hello, ' + name + '!';
  }
}
@Injectable()
@Activities()
class Greetings implements GreetingActivities {
  constructor(private readonly formatter: Formatter) {}
  @Activity()
  async greet(name: string) {
    return this.formatter.format(name);
  }
}

@Module({ providers: [Formatter, Greetings] })
export class GreetingActivitiesModule {}

@Module({
  imports: [
    GreetingActivitiesModule,
    TemporalModule.registerWorker({
      taskQueue: process.argv[3] ?? 'greetings',
      workflowsPath: require.resolve('./workflows'),
    }),
  ],
})
export class GreetingWorkerModule {}
