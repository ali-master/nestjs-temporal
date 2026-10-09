import { isIP } from 'node:net';
import type { Provider } from '@nestjs/common';
import type {
  TemporalOptions,
  AsyncOptions,
  OptionsFactory,
} from '../interfaces/options';

export function nonempty(value: string, label: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim() !== value)
    throw new Error('Invalid Temporal ' + label);
  return value;
}
export function registration(name = 'default') {
  return nonempty(name, 'registration name');
}
function checkPort(port: number) {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('Invalid Temporal port');
}
function hostname(input: string) {
  const host = nonempty(input, 'host');
  if (isIP(host) === 6) return '[' + host + ']';
  if (
    host.startsWith('[') &&
    host.endsWith(']') &&
    isIP(host.slice(1, -1)) === 6
  )
    return host;
  if (!/^[a-zA-Z0-9._-]+$/.test(host)) throw new Error('Invalid Temporal host');
  return host;
}
export function endpoint({
  address,
  host,
  port,
  namespace,
  tls,
  metadata,
  apiKey,
}: TemporalOptions) {
  if (namespace !== undefined) nonempty(namespace, 'namespace');
  if (address !== undefined) {
    if (host !== undefined || port !== undefined)
      throw new Error('Choose Temporal address or host/port');
    const parts = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(
      nonempty(address, 'address'),
    );
    if (!parts)
      throw new Error('Invalid Temporal address, bracket IPv6 literals');
    hostname(parts[1]);
    if (parts[2]) checkPort(Number(parts[2]));
  } else if (host !== undefined) {
    address = hostname(host);
    if (port !== undefined) {
      checkPort(port);
      address += ':' + port;
    }
  } else if (port !== undefined) throw new Error('Temporal port requires host');
  return { address, tls, metadata, apiKey };
}

export function validateAuth(
  options: Pick<TemporalOptions, 'tls' | 'metadata'> & {
    apiKey?: string | (() => string);
    credentials?: unknown;
  },
) {
  if (typeof options.apiKey === 'string') nonempty(options.apiKey, 'API key');
  if (options.apiKey && options.tls === false)
    throw new Error('Temporal API keys require TLS');
  if (
    options.apiKey &&
    Object.keys(options.metadata ?? {}).some(
      (k) => k.toLowerCase() === 'authorization',
    )
  )
    throw new Error('Choose apiKey or authorization metadata');
  if (options.credentials && (options.apiKey || options.tls))
    throw new Error('Cannot combine credentials with TLS or apiKey');
}
export function providers<T>(
  token: symbol,
  options: AsyncOptions<T>,
): Provider[] {
  if ('useFactory' in options)
    return [
      {
        provide: token,
        useFactory: options.useFactory,
        inject: options.inject ?? [],
      },
    ];
  const factory =
    'useClass' in options ? options.useClass : options.useExisting;
  return [
    ...('useClass' in options ? [options.useClass] : []),
    {
      provide: token,
      inject: [factory],
      useFactory: (f: OptionsFactory<T>) => f.createTemporalOptions(),
    },
  ];
}
