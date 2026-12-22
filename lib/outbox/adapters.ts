import type { OutboxQuery, OutboxRow } from './index';

export function prismaQuery(tx: {
  $queryRawUnsafe(query: string, ...params: unknown[]): Promise<unknown>;
}): OutboxQuery {
  return async (query, params) =>
    (await tx.$queryRawUnsafe(query, ...params)) as OutboxRow[];
}
export function typeormQuery(tx: {
  query(query: string, params: unknown[]): Promise<unknown>;
}): OutboxQuery {
  return async (query, params) => {
    const result = (await tx.query(query, params)) as
      OutboxRow[] | [OutboxRow[], number];
    return Array.isArray(result[0]) ? result[0] : (result as OutboxRow[]);
  };
}
export function postgresQuery(tx: {
  query(sql: string, params: unknown[]): Promise<{ rows: OutboxRow[] }>;
}): OutboxQuery {
  return async (query, params) => (await tx.query(query, params)).rows;
}
export function drizzleQuery<Statement>(
  tx: { execute(statement: Statement): PromiseLike<unknown> },
  sql: (chunks: TemplateStringsArray, ...values: unknown[]) => Statement,
): OutboxQuery {
  return async (query, params) => {
    const values: unknown[] = [];
    const chunks = query.split(/\$\d+/);
    for (const match of query.matchAll(/\$(\d+)/g))
      values.push(params[Number(match[1]) - 1]);
    const parts = Object.assign(chunks, { raw: chunks.slice() });
    const result = (await tx.execute(sql(parts, ...values))) as
      OutboxRow[] | { rows: OutboxRow[] };
    return Array.isArray(result) ? result : result.rows;
  };
}
