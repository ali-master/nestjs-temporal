import { service, operation } from 'nexus-rpc';
import {
  NexusService,
  NexusOperation,
  nexusHandler,
} from '../lib/worker/nexus';
const spec = service('Orders', { get: operation<string, string>() });
@NexusService(spec)
class Jobs {
  constructor(readonly prefix: string) {}
  @NexusOperation('get') async lookup(_ctx: unknown, id: string) {
    return this.prefix + id;
  }
}
it('binds service operations to injected instances', async () => {
  const h = nexusHandler(new Jobs('got '));
  expect(await (h.handlers.get as Function)({}, 'id')).toBe('got id');
  @NexusService(spec)
  class Empty {}
  expect(() => nexusHandler(new Empty())).toThrow('Missing Nexus operation');
});
