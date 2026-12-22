export interface WorkflowRoute<Input, Context> {
  parse: (raw: unknown) => Input | Promise<Input>;
  authorize: (input: Input, context: Context) => Promise<boolean> | boolean;
  start: (input: Input, context: Context) => Promise<{ workflowId: string }>;
}
import { ForbiddenException } from '@nestjs/common';
export function workflowRoute<I, C>({
  parse,
  authorize,
  start,
}: WorkflowRoute<I, C>) {
  const dispatch = async (raw: unknown, ctx: C) => {
    const input = await parse(raw);
    if ((await authorize(input, ctx)) !== true) throw new ForbiddenException();
    const { workflowId } = await start(input, ctx);
    return { workflowId };
  };
  return {
    rpc: dispatch,
    graphql: (_parent: unknown, args: { input: unknown }, ctx: C) =>
      dispatch(args.input, ctx),
    express: (
      req: C & { body: unknown },
      res: { status: (code: number) => { json: (body: unknown) => unknown } },
      next: (e: unknown) => void,
    ) =>
      dispatch(req.body, req)
        .then((value) => res.status(202).json(value))
        .catch(next),
    fastify: async (
      req: C & { body: unknown },
      reply: { code: (code: number) => unknown },
    ) => {
      const result = await dispatch(req.body, req);
      reply.code(202);
      return result;
    },
  };
}
