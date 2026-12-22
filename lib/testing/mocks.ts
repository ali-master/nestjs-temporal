import {
  Injectable,
  Module,
  type Abstract,
  type DynamicModule,
} from '@nestjs/common';
import type { TemporalWorkflow } from '../workflow.provider';
import type { Workflow, WorkflowResultType } from '@temporalio/client';
import { MockActivityEnvironment } from '@temporalio/testing';

type Handler = (...args: any[]) => unknown;
type Token = Abstract<TemporalWorkflow<Workflow>>;
export class MockWorkflow<T extends Workflow> {
  readonly starts: unknown[][] = [];
  readonly signals: { id: string; name: string; args: unknown[] }[] = [];
  private readonly handlers = new Map<string, Handler>();
  private run: Handler = () => {
    throw new Error('Unconfigured workflow mock');
  };
  resolve(result: WorkflowResultType<T>) {
    this.run = () => result;
    return this;
  }
  reject(error: unknown) {
    this.run = () => {
      throw error;
    };
    return this;
  }
  implement(fn: T) {
    this.run = fn;
    return this;
  }
  onQuery(name: string, fn: Handler) {
    this.handlers.set('query:' + name, fn);
    return this;
  }
  onSignal(name: string, fn: Handler) {
    this.handlers.set('signal:' + name, fn);
    return this;
  }
  onUpdate(name: string, fn: Handler) {
    this.handlers.set('update:' + name, fn);
    return this;
  }
  getHandle(id: string) {
    const invoke = async (
      kind: string,
      def: string | { name: string },
      ...args: unknown[]
    ) => {
      const name = typeof def === 'string' ? def : def.name;
      if (kind === 'signal') this.signals.push({ id, name, args });
      const f = this.handlers.get(kind + ':' + name);
      if (!f) throw new Error('Unconfigured ' + kind + ' ' + name);
      return f(...args);
    };
    return {
      workflowId: id,
      result: () => this.result(id),
      signal: invoke.bind(null, 'signal'),
      query: invoke.bind(null, 'query'),
      executeUpdate: invoke.bind(null, 'update'),
    };
  }
  private results = new Map<string, Promise<unknown>>();
  private explicit = false;
  useStartOptions() {
    this.explicit = true;
    return this;
  }
  async start(...input: any[]) {
    const options = this.explicit ? input[0] : undefined;
    if (this.explicit && (!options?.workflowId || !options?.taskQueue))
      throw new Error('Expected explicit workflow start options');
    const args = options ? (options.args ?? []) : input;
    const id = options?.workflowId ?? 'mock-' + this.starts.length;
    this.starts.push(input);
    const promise = Promise.resolve().then(() => this.run(...args));
    promise.catch(() => undefined);
    this.results.set(id, promise);
    return this.getHandle(id);
  }
  async execute(...args: unknown[]) {
    return (await this.start(...args)).result();
  }
  async result(id: string) {
    if (!this.results.has(id)) throw new Error('Unknown workflow ' + id);
    return this.results.get(id);
  }
  query(id: string, ...args: [string | { name: string }, ...unknown[]]) {
    return this.getHandle(id).query(...args);
  }
  signal(id: string, ...args: [string | { name: string }, ...unknown[]]) {
    return this.getHandle(id).signal(...args);
  }
  update(id: string, ...args: [string | { name: string }, ...unknown[]]) {
    return this.getHandle(id).executeUpdate(...args);
  }
}
@Injectable()
export class TemporalMockService {
  private readonly workflows = new Map<Token, MockWorkflow<any>>();
  private readonly activities = new Map<string, Handler>();
  mockWorkflow<T extends Workflow>(
    token: Abstract<TemporalWorkflow<T>>,
  ): MockWorkflow<T> {
    if (!this.workflows.has(token))
      this.workflows.set(token, new MockWorkflow<T>());
    return this.workflows.get(token)!;
  }
  mockActivity(name: string, fn: Handler) {
    this.activities.set(name, fn);
    return this;
  }
  async runActivity(name: string, ...args: unknown[]) {
    const fn = this.activities.get(name);
    if (!fn) throw new Error('Unconfigured activity ' + name);
    return new MockActivityEnvironment().run(async () => fn(...args));
  }
}
@Module({})
export class TemporalTestingModule {
  static forRoot({
    workflows = [],
  }: { workflows?: Token[] } = {}): DynamicModule {
    const providers = workflows.map((provide) => ({
      provide,
      inject: [TemporalMockService],
      useFactory: (service: TemporalMockService) =>
        service.mockWorkflow(provide),
    }));
    return {
      module: TemporalTestingModule,
      providers: [TemporalMockService, ...providers],
      exports: [TemporalMockService, ...workflows],
    };
  }
}
export const temporalMatchers = {
  toHaveStartedWorkflow(service: TemporalMockService, token: Token) {
    const count = service.mockWorkflow(token).starts.length;
    return {
      pass: count > 0,
      message: () => token.name + ' started ' + count + ' time(s)',
    };
  },
};
