# 0.3.0 • Activity execution

Decorated Activity providers support Nest class and method decorators. Guards run first, then interceptors wrap pipes and the method. Filters run from method to class and respect @Catch. Return a result or throw an ApplicationFailure in a filter. The context type is temporal. Read arguments via getArgs(), without an HTTP request. Register injectable enhancers as providers. Plain SDK activities and global HTTP enhancers are outside this pipeline.

Use `@UsePipes(new TemporalSchemaPipe(schema))` with a Zod schema supporting parseAsync, or `@UsePipes(new ValidationPipe({ transform: true }))` with class-validator and class-transformer installed. Each argument is treated as a body parameter with its emitted design type. ValidationPipe exceptions follow normal Nest filters. Schema rejection and denied guards produce permanent failures. Use `@NonRetryable()` on an Error subclass for permanent domain failures. Avoid secrets in error messages.
