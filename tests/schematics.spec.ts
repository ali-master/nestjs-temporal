import { SchematicTestRunner } from '@angular-devkit/schematics/testing';
import { resolve } from 'node:path';
it('writes an isolated workflow and feature through the schematic collection', async () => {
  const runner = new SchematicTestRunner(
    'temporal',
    resolve('schematics/collection.json'),
  );
  const tree = await runner.runSchematic('workflow', { name: 'order' });
  expect(tree.readText('/src/order/feature.ts')).toContain('OrderWorkflow');
  expect(tree.readText('/src/order/workflows.ts')).not.toContain('nestjs');
  await expect(
    runner.runSchematic('workflow', { name: '../oops' }),
  ).rejects.toThrow();
});
