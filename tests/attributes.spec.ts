import { searchAttributes } from '../lib/attributes';
import { defineSearchAttributeKey } from '@temporalio/common';
it('converts only declared typed visibility fields', () => {
  const schema = { OrderId: 'KEYWORD', Total: 'INT' } as const;
  const attrs = searchAttributes(schema, { OrderId: 'x', Total: 3 });
  expect(attrs.get(defineSearchAttributeKey('Total', 'INT'))).toBe(3);
  expect(() => searchAttributes(schema, { Missing: 1 } as never)).toThrow(
    'Unknown',
  );
  const invalidInput = () => {
    // @ts-expect-error numeric attribute
    searchAttributes(schema, { Total: '3' });
  };
  expect(invalidInput).toBeTypeOf('function');
});
