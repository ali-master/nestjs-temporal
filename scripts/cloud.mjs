import { Connection } from '@usex/nestjs-temporal';
import { cloud } from '../sample/dist/cloud.js';
import { test } from 'node:test';

const {
  TEST_TEMPORAL_ADDRESS: address,
  TEST_TEMPORAL_NAMESPACE: namespace,
  TEST_TEMPORAL_API_KEY: apiKey,
} = process.env;
test(
  'Cloud test namespace is readable',
  {
    skip:
      address && namespace && apiKey
        ? false
        : 'Requires explicit test endpoint, namespace and API key',
  },
  async () => {
    const { tls } = cloud(address, namespace, apiKey);
    const connection = await Connection.connect({ address, tls, apiKey });
    try {
      await connection.withDeadline(Date.now() + 10000, () =>
        connection.workflowService.describeNamespace({ namespace }),
      );
    } finally {
      await connection.close();
    }
  },
);
