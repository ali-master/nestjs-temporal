import { EncryptedPayloadCodec } from '../lib/encryption';
import { randomBytes } from 'node:crypto';
it('protects data and metadata, authenticates the envelope and allows key rotation', async () => {
  const keys = new Map([
    ['a', randomBytes(32)],
    ['b', randomBytes(32)],
  ]);
  const old = new EncryptedPayloadCodec({ activeKey: 'a', keys });
  const next = new EncryptedPayloadCodec({ activeKey: 'b', keys });
  const original = {
    metadata: { encoding: Buffer.from('json/plain') },
    data: Buffer.from('test'),
  };
  const [one, two] = await old.encode([original, original]);
  expect(one.data).not.toEqual(two.data);
  expect((await next.decode([one]))[0]).toMatchObject(original);
  await expect(next.decode([original])).rejects.toThrow();
  one.data![12] ^= 1;
  await expect(next.decode([one])).rejects.toThrow();
  expect(
    () => new EncryptedPayloadCodec({ activeKey: 'none', keys }),
  ).toThrow();
});
