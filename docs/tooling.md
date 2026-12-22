# 0.7.0 • Build tools

Use the installed nest-temporal binary from npm scripts. Each output is atomically replaced, so designate a generated file. Do not point output at source files.

```sh
npx nest-temporal contracts src/workflows.ts src/generated.ts
npx nest-temporal policies dist/jobs.js src/policies.ts Jobs
npx nest-temporal bundle src/workflows.ts dist/workflows.bundle.js
npx nest-temporal replay src/workflows.ts history.json
```

Install @babel/parser 7 for contracts. Named exported async functions and async function variables generate class tokens and wire names. Use dedicated entry files. Aliases, default exports, re-exports and non-async helpers are skipped. Type-only references require the corresponding workflow sources or declarations at compile time. No Workflow code executes during generation.

Policies loads a trusted compiled CommonJS Activity module. Supply JSON-safe options. Bundle and replay need Worker peers. Run the bundle command in your build and set workflowBundle.codePath on the Worker. For custom interceptors use bundleWorkflows(options, output) from /tooling, which accepts Worker bundle options and returns the codePath object. The SDK also bundles workflowsPath automatically on startup. Include the replay step in CI after compiling the library.
