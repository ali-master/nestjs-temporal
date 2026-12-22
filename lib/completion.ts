import { Client } from '@temporalio/client';
import { getTemporalClientToken } from './decorators/inject';
export class TemporalActivityCompletion {
  constructor(private readonly client: Client) {}
  private token(value: Uint8Array) {
    if (!(value instanceof Uint8Array) || !value.length)
      throw Error('Invalid activity token');
    return value;
  }
  complete(token: Uint8Array, result: unknown) {
    return this.client.activity.complete(this.token(token), result);
  }
  fail(token: Uint8Array, error: unknown) {
    return this.client.activity.fail(this.token(token), error);
  }
  heartbeat(token: Uint8Array, details?: unknown) {
    return this.client.activity.heartbeat(this.token(token), details);
  }
  cancel(token: Uint8Array, details?: unknown) {
    return this.client.activity.reportCancellation(this.token(token), details);
  }
}
export function provideActivityCompletion(name?: string) {
  return {
    provide: TemporalActivityCompletion,
    inject: [getTemporalClientToken(name)],
    useFactory: (client: Client | null) => {
      if (!client) throw Error('Completion requires a client');
      return new TemporalActivityCompletion(client);
    },
  };
}
