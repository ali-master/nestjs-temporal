import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TemporalModule } from '@usex/nestjs-temporal';
import { GreetingWorkerModule } from './worker.module';
import { Greeter, GreetingsModule } from './service';

@Module({
  imports: [
    GreetingsModule,
    GreetingWorkerModule,
    TemporalModule.forRoot({
      address: process.argv[2] ?? 'localhost:7233',
      namespace: 'default',
    }),
  ],
})
class AppModule {}
async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    console.log(await app.get(Greeter).run('Ada', process.argv[3]));
  } finally {
    await app.close();
  }
}
void main();
