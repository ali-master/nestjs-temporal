import { Controller, Module, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { TemporalModule } from '@usex/nestjs-temporal';
import { Greeter, GreetingsModule } from './service';

@Controller()
export class HttpProducer {
  constructor(private readonly greeter: Greeter) {}
  @Post('hello')
  hello() {
    return this.greeter.run('Ada', process.argv[3]);
  }
}

export async function http(fastify: boolean) {
  @Module({
    imports: [
      GreetingsModule,
      TemporalModule.forRoot({ address: process.argv[2] ?? 'localhost:7233' }),
    ],
    controllers: [HttpProducer],
  })
  class Api {}
  return NestFactory.create(
    Api,
    fastify ? new FastifyAdapter() : new ExpressAdapter(),
    { logger: false, abortOnError: false },
  );
}

if (require.main === module)
  void http(process.argv[4] === 'fastify').then(async (app) => {
    const close = () => void app.close();
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
    await app.listen(Number(process.argv[5] ?? 3000), '127.0.0.1');
    console.log('POST ' + (await app.getUrl()) + '/hello');
  });
