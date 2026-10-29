import { proxyActivities, patched, sleep } from '@temporalio/workflow';
import type { GreetingActivities, Hello } from './contracts';
const { greet } = proxyActivities<GreetingActivities>({
  startToCloseTimeout: '10s',
});
export const hello: Hello = async function hello(name) {
  if (patched('hello-delay-v1')) await sleep(5);
  return greet(name);
};
