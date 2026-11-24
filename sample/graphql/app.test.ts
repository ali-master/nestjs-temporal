import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { GraphQLModule, Resolver, Mutation, Query } from '@nestjs/graphql';
import { ApolloDriver } from '@nestjs/apollo';
import { MercuriusDriver } from '@nestjs/mercurius';
import { ExpressAdapter } from '@nestjs/platform-express';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import {
  Client,
  InjectTemporalClient,
  TemporalModule,
} from '@usex/nestjs-temporal';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';

@Resolver()
class Producer {
  constructor(@InjectTemporalClient() private readonly client: Client) {}
  @Query(() => String)
  service() {
    return 'greetings';
  }
  @Mutation(() => String)
  hello() {
    return this.client.workflow.execute<(name: string) => Promise<string>>(
      'hello',
      {
        taskQueue: process.argv[3] ?? 'greetings',
        workflowId: randomUUID(),
        args: ['Ada'],
        workflowExecutionTimeout: '30s',
      },
    );
  }
}

for (const mercurius of [false, true])
  test(mercurius ? 'Mercurius / Fastify' : 'Apollo / Express', async () => {
    @Module({
      imports: [
        TemporalModule.forRoot({
          address: process.argv[2] ?? 'localhost:7233',
        }),
        GraphQLModule.forRoot({
          driver: mercurius ? MercuriusDriver : ApolloDriver,
          autoSchemaFile: true,
        }),
      ],
      providers: [Producer],
    })
    class Api {}
    const app = await NestFactory.create(
      Api,
      mercurius ? new FastifyAdapter() : new ExpressAdapter(),
      { logger: false, abortOnError: false },
    );
    try {
      await app.listen(0, '127.0.0.1');
      const res = await fetch((await app.getUrl()) + '/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: 'mutation { hello }' }),
        signal: AbortSignal.timeout(35000),
      });
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { data: { hello: 'Hello, Ada!' } });
    } finally {
      await app.close();
    }
  });
