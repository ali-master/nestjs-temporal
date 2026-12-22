#!/usr/bin/env node
import { resolve } from 'node:path';
import { bundleWorkflows, generateContracts, writeArtifact } from './index';
async function main([command, entry, out, ...others]: string[]) {
  if (entry && out) {
    if (command === 'bundle')
      return bundleWorkflows({ workflowsPath: entry }, out);
    if (command === 'contracts') return generateContracts(entry, out);
    if (command === 'replay') {
      const { replayFiles } = await import('../testing/replay.js');
      return replayFiles({ workflowsPath: resolve(entry) }, [out, ...others]);
    }
    if (command === 'policies' && others.length === 1) {
      if (resolve(entry) === resolve(out)) throw Error('Use a separate output');
      const { activityPolicies } = await import('../worker/activities.js');
      const policies = activityPolicies(require(resolve(entry))[others[0]]);
      if (!Object.keys(policies).length) throw Error('No policies found');
      return writeArtifact(
        out,
        'export default ' + JSON.stringify(policies, null, 2) + ' as const;\n',
      );
    }
  }
  throw new Error(
    'nest-temporal bundle|contracts <entry> <output> / policies <compiled-entry> <output> <class> / replay <entry> <history...>',
  );
}
main(process.argv.slice(2)).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
