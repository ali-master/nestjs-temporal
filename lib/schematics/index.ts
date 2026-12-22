import type { Rule } from '@angular-devkit/schematics';
export function workflow({ name }: { name: string }): Rule {
  if (!/^[a-z][a-zA-Z0-9]*$/.test(name))
    throw Error('Use a lower camel case workflow name');
  const token = name[0].toUpperCase() + name.slice(1) + 'Workflow';
  return (tree) => {
    const folder = '/src/' + name + '/';
    tree.create(
      folder + 'workflows.ts',
      'export async function ' +
        name +
        '(id: string): Promise<string> {\n  return id;\n}\n',
    );
    tree.create(
      folder + 'feature.ts',
      "import { TemporalModule, TemporalWorkflow } from '@usex/nestjs-temporal';\nimport type { " +
        name +
        " } from './workflows.js';\n\nexport abstract class " +
        token +
        ' extends TemporalWorkflow<typeof ' +
        name +
        '> {}\nexport const feature = TemporalModule.forFeature([{ workflow: ' +
        token +
        ", name: '" +
        name +
        "', taskQueue: '" +
        name +
        "', workflowId: (id: string) => '" +
        name +
        "-' + id }]);\n",
    );
    return tree;
  };
}
