import type { TemporalOptions } from '@usex/nestjs-temporal';

/** Supply the exact endpoint and namespace from your test account. */
export function cloud(
  address: string,
  namespace: string,
  auth: string | { crt: Uint8Array; key: Uint8Array },
): TemporalOptions {
  return {
    address,
    namespace,
    ...(typeof auth === 'string'
      ? { apiKey: auth, tls: true }
      : { tls: { clientCertPair: auth } }),
  };
}
