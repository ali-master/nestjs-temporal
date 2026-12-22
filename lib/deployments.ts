import type { Client } from '@temporalio/client';
import { nonempty } from './utils/options';

export function versionedWorker(
  deploymentName: string,
  buildId: string,
  behavior: 'PINNED' | 'AUTO_UPGRADE',
) {
  return {
    workerDeploymentOptions: {
      version: {
        deploymentName: nonempty(deploymentName, 'deployment'),
        buildId: nonempty(buildId, 'build id'),
      },
      defaultVersioningBehavior: behavior,
      useWorkerVersioning: true as const,
    },
  };
}
export class TemporalDeployment {
  constructor(
    private readonly client: Client,
    private readonly name: string,
  ) {
    nonempty(name, 'deployment');
  }
  private get target() {
    return {
      namespace: this.client.options.namespace,
      deploymentName: this.name,
    };
  }
  describe() {
    return this.client.workflowService.describeWorkerDeployment(this.target);
  }
  private change(buildId: string, conflictToken: Uint8Array) {
    if (!conflictToken?.length)
      throw Error('Missing deployment conflict token');
    return {
      ...this.target,
      identity: this.client.options.identity,
      buildId: nonempty(buildId, 'build id'),
      conflictToken,
    };
  }
  promote(buildId: string, token: Uint8Array) {
    return this.client.workflowService.setWorkerDeploymentCurrentVersion(
      this.change(buildId, token),
    );
  }
  ramp(buildId: string, percentage: number, token: Uint8Array) {
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100)
      throw Error('Invalid ramp percentage');
    return this.client.workflowService.setWorkerDeploymentRampingVersion({
      ...this.change(buildId, token),
      percentage,
    });
  }
}
