import { prismaQuery, drizzleQuery, typeormQuery } from '../lib/outbox';
it('conserves placeholders with all ORM adapters', async () => {
  const args = ["x';--", 2];
  const q = 'SELECT $2,$1,$2';
  const rows = [{ a: 1 }];
  expect(
    await prismaQuery({ $queryRawUnsafe: async () => rows })(q, args),
  ).toEqual(rows);
  expect(await typeormQuery({ query: async () => [rows, 1] })(q, args)).toEqual(
    rows,
  );
  expect(
    await drizzleQuery(
      { execute: async (s) => ({ rows: s }) },
      (parts, ...v) => {
        expect([...parts]).toEqual(['SELECT ', ',', ',', '']);
        return v;
      },
    )(q, args),
  ).toEqual([2, args[0], 2]);
});
