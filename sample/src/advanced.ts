import {
  ActivityCancellationType,
  ApplicationFailure,
  CancellationScope,
  allHandlersFinished,
  condition,
  continueAsNew,
  executeChild,
  getExternalWorkflowHandle,
  proxyActivities,
  proxyLocalActivities,
  setHandler,
  sleep,
  workflowInfo,
} from '@temporalio/workflow';
import { status, decide, approve } from './messages';
import type { Orders, normalize } from './orders';
export { hello } from './workflows';

type Tasks = Pick<Orders, 'charge' | 'release' | 'track' | 'defer'> & {
  reserve: Orders['hold'];
};
function remote() {
  return proxyActivities<Tasks>({
    taskQueue: workflowInfo().taskQueue + '-activities',
    startToCloseTimeout: '30s',
    retry: { maximumAttempts: 3, initialInterval: 100 },
  });
}
const local = proxyLocalActivities<{ normalize: typeof normalize }>({
  startToCloseTimeout: '5s',
});

export async function order(id: string, decline: boolean) {
  const tasks = remote();
  const key = await local.normalize(id);
  try {
    const attempts = await tasks.reserve(key);
    await tasks.charge(decline);
    return attempts;
  } catch (error) {
    // A timed-out reservation may already have committed.
    await CancellationScope.nonCancellable(() => tasks.release(key));
    throw error;
  }
}
export async function approval(timeout = 60000) {
  let state = 'pending';
  setHandler(status, () => state);
  setHandler(approve, () => {
    if (state === 'pending') state = 'approved';
  });
  setHandler(decide, (choice) => (state = choice), {
    validator: (choice) => {
      if (!['approved', 'rejected'].includes(choice) || state !== 'pending')
        throw ApplicationFailure.nonRetryable('Invalid decision');
    },
  });
  if (!(await condition(() => state !== 'pending', timeout))) state = 'expired';
  await condition(allHandlersFinished);
  return state;
}
export async function notify(id: string) {
  await getExternalWorkflowHandle(id).signal(approve);
}
export async function fanout(names: string[]) {
  return Promise.all(
    names.map((name, i) =>
      executeChild('hello', {
        workflowId: workflowInfo().workflowId + '-' + i,
        args: [name],
      }),
    ),
  );
}
export async function pages(remaining: number): Promise<string> {
  await sleep(20);
  if (remaining > 1) return continueAsNew<typeof pages>(remaining - 1);
  return 'finished';
}
export async function tracking(key: string) {
  const { track } = proxyActivities<Pick<Tasks, 'track'>>({
    taskQueue: workflowInfo().taskQueue + '-activities',
    startToCloseTimeout: '1m',
    heartbeatTimeout: '2s',
    cancellationType: ActivityCancellationType.WAIT_CANCELLATION_COMPLETED,
  });
  return track(key);
}
export async function delegated(key: string) {
  return remote().defer(key);
}
