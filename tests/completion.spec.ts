import { vi } from 'vitest';
import { provideActivityCompletion } from '../lib/completion';
it('forwards opaque task tokens only to the scoped client', async () => {
  const complete = vi.fn();
  const c = provideActivityCompletion('east').useFactory({
    activity: { complete },
  } as never);
  expect(() => c.complete(new Uint8Array(), 'x')).toThrow('token');
  await c.complete(Uint8Array.of(2), 'ok');
  expect(complete).toHaveBeenCalledWith(Uint8Array.of(2), 'ok');
});
