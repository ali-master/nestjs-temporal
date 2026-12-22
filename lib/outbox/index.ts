import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import {
  WorkflowExecutionAlreadyStartedError,
  type Client,
  type Workflow,
} from '@temporalio/client';
import type { TemporalWorkflow } from '../workflow.provider';
import { nonempty } from '../utils/options';

export const outboxSchema = `CREATE TABLE temporal_outbox (
 workflow_id text PRIMARY KEY, workflow_type text NOT NULL, queue text NOT NULL, args jsonb NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','claimed','delivered','dead')),
 due timestamptz NOT NULL DEFAULT now(), lease uuid, attempts integer NOT NULL DEFAULT 0
)`;
export interface OutboxRow {
  workflow_id: string;
  workflow_type: string;
  queue: string;
  args: unknown[];
  attempts: number;
}
export type OutboxQuery = (
  sql: string,
  params: unknown[],
) => Promise<OutboxRow[]>;
export interface DispatchOptions {
  leaseMs?: number;
  maxAttempts?: number;
  retryMs?: number;
}
function positive(value: number) {
  if (!Number.isSafeInteger(value) || value < 1)
    throw Error('Expected positive integer');
  return value;
}
export class TemporalOutbox {
  constructor(
    private readonly db: OutboxQuery,
    private readonly client: Client,
  ) {}
  async enqueue<T extends Workflow>(
    tx: OutboxQuery,
    workflow: string | TemporalWorkflow<T>,
    opts: { workflowId: string; taskQueue: string; args: Parameters<T> },
  ) {
    const type =
      typeof workflow === 'string' ? workflow : workflow.workflowType;
    if (!Array.isArray(opts.args)) throw Error('Expected argument array');
    const json = JSON.stringify(opts.args, (_key, v) => {
      if (
        typeof v === 'undefined' ||
        typeof v === 'function' ||
        typeof v === 'symbol' ||
        (typeof v === 'number' && !Number.isFinite(v))
      )
        throw Error('Expected JSON arguments');
      return v;
    });
    const rows = await tx(
      `INSERT INTO temporal_outbox (workflow_id,workflow_type,queue,args)
 VALUES ($1,$2,$3,$4::jsonb) ON CONFLICT (workflow_id) DO UPDATE SET workflow_id=excluded.workflow_id
 WHERE (temporal_outbox.workflow_type,temporal_outbox.queue,temporal_outbox.args)=(excluded.workflow_type,excluded.queue,excluded.args)
 RETURNING *`,
      [
        nonempty(opts.workflowId, 'workflow id'),
        nonempty(type, 'workflow type'),
        nonempty(opts.taskQueue, 'task queue'),
        json,
      ],
    );
    if (!rows.length)
      throw Error('Workflow ID reused with different outbox input');
  }
  async dispatchOne({
    leaseMs = 60000,
    maxAttempts = 8,
    retryMs = 1000,
  }: DispatchOptions = {}) {
    positive(leaseMs);
    positive(maxAttempts);
    positive(retryMs);
    const lease = randomUUID();
    const [row] = await this.db(
      `WITH candidate AS (
 SELECT workflow_id FROM temporal_outbox WHERE status IN ('pending','claimed') AND due<=now()
 ORDER BY due,workflow_id LIMIT 1 FOR UPDATE SKIP LOCKED)
 UPDATE temporal_outbox t SET status='claimed',lease=$1::uuid,attempts=attempts+1,due=now()+$2::double precision*interval '1 millisecond'
 FROM candidate WHERE t.workflow_id=candidate.workflow_id RETURNING t.*`,
      [lease, leaseMs],
    );
    if (!row) return 'idle';
    let outcome = 'delivered';
    try {
      await this.client.workflow.start(row.workflow_type, {
        workflowId: row.workflow_id,
        taskQueue: row.queue,
        args: row.args,
        workflowIdReusePolicy: 'REJECT_DUPLICATE',
        workflowIdConflictPolicy: 'FAIL',
      });
    } catch (error) {
      if (!(
        error instanceof WorkflowExecutionAlreadyStartedError &&
        error.workflowId === row.workflow_id &&
        error.workflowType === row.workflow_type
      )) {
        outcome = row.attempts >= maxAttempts ? 'dead' : 'pending';
      }
    }
    const updated = await this.db(
      `UPDATE temporal_outbox SET lease=NULL,status=$3,due=now()+$4::double precision*interval '1 millisecond'
 WHERE workflow_id=$1 AND lease=$2::uuid RETURNING *`,
      [
        row.workflow_id,
        lease,
        outcome,
        Math.min(3600000, retryMs * 2 ** Math.min(row.attempts - 1, 20)),
      ],
    );
    return updated.length ? outcome : 'stale';
  }
  async retryDead(id: string) {
    const rows = await this.db(
      "UPDATE temporal_outbox SET status='pending',attempts=0,due=now() WHERE workflow_id=$1 AND status='dead' RETURNING *",
      [id],
    );
    return !!rows.length;
  }
  async run(
    signal: AbortSignal,
    options: DispatchOptions & {
      pollMs?: number;
      onResult?: (result: string) => void;
    } = {},
  ) {
    const ms = positive(options.pollMs ?? 500);
    while (!signal.aborted) {
      const status = await this.dispatchOne(options);
      options.onResult?.(status);
      if (status === 'idle')
        await delay(ms, undefined, { signal }).catch((e) => {
          if (!signal.aborted) throw e;
        });
    }
  }
}
export * from './adapters';
