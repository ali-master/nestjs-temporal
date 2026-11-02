import 'reflect-metadata';
import { Runtime } from '@temporalio/worker';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TemporalModule } from '@usex/nestjs-temporal';
import { GreetingWorkerModule } from './worker.module';

@Module({
  imports: [
    GreetingWorkerModule,
    TemporalModule.forRoot({
      address: process.argv[2] ?? 'localhost:7233',
      client: false,
    }),
  ],
})
class WorkerModule {}
async function main() {
  Runtime.install({ shutdownSignals: [] });
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: false,
    abortOnError: false,
  });
  const close = () => void app.close();
  if (process.send) {
    process.once('message', close);
    process.send('ready');
  } else {
    console.log('Worker started');
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
  }
}
void main();
