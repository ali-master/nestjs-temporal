import { Injectable } from '@nestjs/common';
import { Activities, Activity } from '@usex/nestjs-temporal/worker';
import {
  Context,
  ApplicationFailure,
  CompleteAsyncError,
} from '@temporalio/activity';

@Injectable()
@Activities({ worker: 'orders' })
export class Orders {
  // The demo store lasts one process. Production uses a durable unique key per operation.
  readonly reserved = new Set<string>();
  readonly refunded = new Set<string>();
  readonly pending = new Map<string, Uint8Array>();
  readonly progress = new Map<string, number>();
  readonly cancelled = new Set<string>();
  @Activity('reserve')
  async hold(key: string) {
    this.reserved.add(key);
    const { attempt } = Context.current().info;
    if (attempt === 1)
      throw ApplicationFailure.retryable(
        'Temporary unavailability',
        'Unavailable',
      );
    return attempt;
  }
  @Activity()
  async charge(decline: boolean) {
    if (decline)
      throw ApplicationFailure.nonRetryable('Card declined', 'Declined');
  }
  @Activity()
  async release(key: string) {
    this.reserved.delete(key);
    this.refunded.add(key);
  }
  @Activity()
  async track(key: string) {
    const ctx = Context.current();
    let n = Number(ctx.info.heartbeatDetails ?? 0);
    try {
      for (;;) {
        ctx.heartbeat(++n);
        this.progress.set(key, n);
        await ctx.sleep(100);
      }
    } finally {
      if (ctx.cancellationSignal.aborted) this.cancelled.add(key);
    }
  }
  @Activity()
  async defer(key: string): Promise<string> {
    this.pending.set(key, Context.current().info.taskToken);
    throw new CompleteAsyncError();
  }
}

export async function normalize(key: string) {
  return key.trim();
}
