import 'reflect-metadata';
import { Module, Controller } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  ClientProxyFactory,
  Transport,
  MessagePattern,
  type MicroserviceOptions,
} from '@nestjs/microservices';
import { TemporalModule } from '@usex/nestjs-temporal';
import { firstValueFrom, timeout } from 'rxjs';
import { test } from 'node:test';
import type { Server, AddressInfo } from 'node:net';
import { strict as assert } from 'node:assert';
import { http } from './http';
import { Greeter, GreetingsModule } from './service';

for (const fastify of [false, true])
  test(fastify ? 'Fastify' : 'Express', async () => {
    const app = await http(fastify);
    try {
      await app.listen(0, '127.0.0.1');
      const res = await fetch((await app.getUrl()) + '/hello', {
        method: 'POST',
        signal: AbortSignal.timeout(35000),
      });
      assert.equal(res.status, 201);
      assert.equal(await res.text(), 'Hello, Ada!');
    } finally {
      await app.close();
    }
  });

@Controller()
class TcpProducer {
  constructor(private readonly greeter: Greeter) {}
  @MessagePattern('hello')
  hello() {
    return this.greeter.run('Ada', process.argv[3]);
  }
}
@Module({
  imports: [
    GreetingsModule,
    TemporalModule.forRoot({ address: process.argv[2] }),
  ],
  controllers: [TcpProducer],
})
class TcpModule {}

test('Nest TCP producer', async () => {
  const host = '127.0.0.1';
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(
    TcpModule,
    {
      transport: Transport.TCP,
      options: { host, port: 0 },
      logger: false,
      abortOnError: false,
    },
  );
  try {
    await app.listen();
    const { port } = app.unwrap<Server>().address() as AddressInfo;
    const proxy = ClientProxyFactory.create({
      transport: Transport.TCP,
      options: { host, port },
    });
    try {
      assert.equal(
        await firstValueFrom(proxy.send('hello', {}).pipe(timeout(35000))),
        'Hello, Ada!',
      );
    } finally {
      proxy.close();
    }
  } finally {
    await app.close();
  }
});
