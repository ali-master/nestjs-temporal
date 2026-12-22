import {
  TypedSearchAttributes,
  defineSearchAttributeKey,
  type SearchAttributePair,
  type SearchAttributeType,
} from '@temporalio/common';
type AttributeValue<T> = Extract<
  SearchAttributePair,
  { key: { type: T } }
>['value'];
export function searchAttributes<S extends Record<string, SearchAttributeType>>(
  schema: S,
  values: Partial<{ [K in keyof S]: AttributeValue<S[K]> }>,
) {
  const pairs: SearchAttributePair[] = [];
  for (const [name, value] of Object.entries(values)) {
    if (!Object.hasOwn(schema, name))
      throw Error('Unknown search attribute ' + name);
    if (value !== undefined)
      pairs.push({
        key: defineSearchAttributeKey(name, schema[name]),
        value,
      } as SearchAttributePair);
  }
  return new TypedSearchAttributes(pairs);
}
