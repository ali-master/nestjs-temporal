import { CancellationScope } from '@temporalio/workflow';
type Compensation = () => Promise<unknown>;
export async function saga<T>(
  run: (defer: (undo: Compensation) => void) => Promise<T>,
): Promise<T> {
  const stack: Compensation[] = [];
  try {
    return await run((undo) => stack.push(undo));
  } catch (cause) {
    const failures: unknown[] = [];
    await CancellationScope.nonCancellable(async () => {
      for (const undo of stack.reverse()) {
        try {
          await undo();
        } catch (error) {
          failures.push(error);
        }
      }
    });
    if (failures.length)
      throw new AggregateError([cause, ...failures], 'Compensation failed');
    throw cause;
  }
}
