# 0.8.0 • Typed visibility

Define `const schema = {OrderId:'KEYWORD', Total:'INT'} as const`. Set `typedSearchAttributes: searchAttributes(schema,{OrderId:id, Total:3})` in start options. Use the same key names and types registered in the target namespace. Values are checked at compile time. Validate external input before use. Do not store confidential data in indexed fields.
