import { proxyActivities, type ActivityOptions } from '@temporalio/workflow';
export type ActivityPolicies<T> = { [K in keyof T]: ActivityOptions };
export function proxyActivityContracts<T extends object>(
  policies: ActivityPolicies<T>,
) {
  const result = Object.create(null);
  for (const [name, opts] of Object.entries<ActivityOptions>(policies)) {
    result[name] =
      proxyActivities<Record<string, () => Promise<unknown>>>(opts)[name];
  }
  return result as ReturnType<typeof proxyActivities<T>>;
}
export { saga } from './saga';
