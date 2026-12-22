# 0.9.0 • Payload encryption

Install @temporalio/proto 1.28.0. Create an EncryptedPayloadCodec from /encryption outside the Workflow sandbox. Configure the same DataConverter on clients, Workers and replay tools.

```ts
const codec = new EncryptedPayloadCodec({ activeKey: 'key-2', keys })
const dataConverter = { payloadCodecs: [codec] }
```

keys is a Map from public key identifiers to secret 32-byte random AES keys. Load keys from a managed secret store. Use separate keys per trust boundary. Encoding uses Node's AES-256-GCM, a fresh 12-byte nonce per payload and a 16-byte tag. It authenticates the format marker and key ID and encrypts the serialized Temporal payload. Keep prior keys available for the full history and archive retention period. Roll out read access before changing the active key. Unknown keys and authentication failures reject decoding.

Plaintext is rejected by default. allowPlaintext is an explicit legacy migration mode and permits unauthenticated input. Visibility fields, IDs, logs, outbox records and unencoded failure messages need separate controls. For production review your failure converter, key lifecycle, nonce budget and codec server authorization. See the [Node crypto API](https://nodejs.org/api/crypto.html) and [Temporal converter guide](https://docs.temporal.io/develop/typescript/converters-and-encryption).
