import { Injectable, Module } from '@nestjs/common';
import { TemporalWorkflow, provideWorkflow } from '@usex/nestjs-temporal';
import type { Hello } from './contracts';
import { randomUUID } from 'node:crypto';

export abstract class HelloWorkflow extends TemporalWorkflow<Hello> {}

@Injectable()
export class Greeter {
  constructor(private readonly hello: HelloWorkflow) {}
  async run(name: string, taskQueue = 'greetings') {
    const handle = await this.hello.start({
      taskQueue,
      workflowId: randomUUID(),
      args: [name],
      workflowExecutionTimeout: '30s',
    });
    return handle.result();
  }
}

@Module({
  providers: [provideWorkflow(HelloWorkflow, 'hello'), Greeter],
  exports: [Greeter],
})
export class GreetingsModule {}
