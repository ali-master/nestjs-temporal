import { endpoint, validateAuth } from '../lib/utils/options';
import { getTemporalClientToken } from '../lib';
import { describe, it, expect } from 'vitest';

describe('Temporal endpoint', () => {
  it('leaves defaults to SDK', () =>
    expect(endpoint({}).address).toBeUndefined());
  it.each([
    [{ host: 'localhost', port: 7233 }, 'localhost:7233'],
    [{ host: '::1', port: 7234 }, '[::1]:7234'],
    [{ address: '[2001:db8::1]:123' }, '[2001:db8::1]:123'],
    [{ host: '[::1]' }, '[::1]'],
    [{ address: 'local.test' }, 'local.test'],
  ] as const)('resolves %j', (o, target) =>
    expect(endpoint(o).address).toBe(target),
  );
  it.each([
    { port: 1 },
    { host: 'x', port: 0 },
    { host: 'x', port: 1.5 },
    { address: 'host:65536' },
    { address: '::1' },
    { address: '[broken]:10' },
    { address: 'host:' },
    { address: '' },
    { namespace: ' ' },
    { host: 'bad/path' },
    { address: 'a', host: 'a' },
    { address: 'https://example.test' },
  ])('rejects %j', (options) => expect(() => endpoint(options)).toThrow());
  it('rejects ambiguous auth without exposing values', () => {
    for (const config of [
      { apiKey: 'sensitive', metadata: { Authorization: 'secret' } },
      { apiKey: 'sensitive', credentials: {} },
      { tls: true, credentials: {} },
    ]) {
      expect(() => validateAuth(config)).toThrow(/credentials|authorization/);
      expect(() => validateAuth(config)).not.toThrow(/secret|sensitive/);
    }
  });
  it('preserves buffers, TLS flags and key factories', () => {
    const tls = { serverRootCACertificate: new Uint8Array([0]) };
    expect(endpoint({ tls }).tls).toBe(tls);
    expect(endpoint({ tls: false }).tls).toBe(false);
    expect(() => validateAuth({ apiKey: () => '' })).not.toThrow();
  });
  it('rejects blank names', () =>
    expect(() => getTemporalClientToken(' ')).toThrow());
});
