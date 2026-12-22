import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { Payload, PayloadCodec } from '@temporalio/common';
import { temporal } from '@temporalio/proto';
const proto = temporal.api.common.v1.Payload;
const encoding = Buffer.from('binary/usex-aes-gcm-v1');
export interface EncryptionOptions {
  activeKey: string;
  keys: ReadonlyMap<string, Uint8Array>;
  allowPlaintext?: boolean;
}
export class EncryptedPayloadCodec implements PayloadCodec {
  private readonly keys = new Map<string, Buffer>();
  private readonly active: string;
  private readonly allowPlaintext: boolean;
  constructor(options: EncryptionOptions) {
    for (const [id, key] of options.keys) {
      if (
        !/^[a-zA-Z0-9._-]{1,128}$/.test(id) ||
        !(key instanceof Uint8Array) ||
        key.length !== 32
      )
        throw Error('Invalid payload key');
      this.keys.set(id, Buffer.from(key));
    }
    this.active = options.activeKey;
    this.allowPlaintext = options.allowPlaintext === true;
    if (!this.keys.has(this.active)) throw Error('Missing active key');
  }
  async encode(payloads: Payload[]): Promise<Payload[]> {
    return payloads.map((payload) => {
      const iv = randomBytes(12),
        keyId = Buffer.from(this.active);
      const cipher = createCipheriv(
        'aes-256-gcm',
        this.keys.get(this.active)!,
        iv,
      );
      cipher.setAAD(Buffer.concat([encoding, keyId]));
      const body = cipher.update(proto.encode(payload).finish());
      return {
        metadata: { encoding: Buffer.from(encoding), keyId },
        data: Buffer.concat([iv, body, cipher.final(), cipher.getAuthTag()]),
      };
    });
  }
  async decode(payloads: Payload[]): Promise<Payload[]> {
    return payloads.map((payload) => {
      const id = Buffer.from(payload.metadata?.keyId ?? []);
      if (!encoding.equals(Buffer.from(payload.metadata?.encoding ?? []))) {
        if (this.allowPlaintext && !id.length) return payload;
        throw Error('Expected encrypted payload');
      }
      const key = this.keys.get(id.toString());
      const bytes = Buffer.from(payload.data ?? []);
      if (!key || bytes.length < 28)
        throw Error('Invalid payload or unavailable key');
      const decipher = createDecipheriv(
        'aes-256-gcm',
        key,
        bytes.subarray(0, 12),
        { authTagLength: 16 },
      );
      decipher.setAAD(Buffer.concat([encoding, id]));
      decipher.setAuthTag(bytes.subarray(-16));
      return proto.decode(
        Buffer.concat([
          decipher.update(bytes.subarray(12, -16)),
          decipher.final(),
        ]),
      );
    });
  }
}
