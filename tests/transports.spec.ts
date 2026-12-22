import { workflowRoute } from '../lib/transports';
import { vi } from 'vitest';
it('protects all adapters and only returns accepted identifiers', async () => {
  const start = vi.fn(async () => ({ workflowId: 'id', secret: true }));
  const route = workflowRoute({
    parse: String,
    authorize: (_, ctx: { user: string }) => ctx.user === 'a',
    start,
  });
  const req = { user: 'a', body: 'id' };
  expect(await route.graphql(null, { input: 1 }, req)).toEqual({
    workflowId: 'id',
  });
  await expect(route.rpc('id', { user: 'b' })).rejects.toThrow();
  const code = vi.fn(),
    json = vi.fn();
  await route.fastify(req, { code });
  expect(code).toHaveBeenCalledWith(202);
  await route.express(req, { status: () => ({ json }) }, vi.fn());
  expect(json).toHaveBeenCalledWith({ workflowId: 'id' });
  expect(start).toHaveBeenCalledTimes(3);
});
