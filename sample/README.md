# Runnable examples

Run from the repository root with `npm ci` and `npm run full:up`. Full is the default target. See the [local guide](../docs/local.md) for Lite port overrides and adapter commands.

| Example | Command | Expected result and cleanup |
| --- | --- | --- |
| Combined producer and worker | `npm run sample:full` | Hello, Ada! The context closes. |
| Independent API and worker | `npm run sample:worker` then `npm run sample:api` in another terminal | POST /hello on 127.0.0.1:3000 returns Hello, Ada! Stop both with Ctrl+C. |
| Standalone shutdown | `npm run test:standalone` | Both HTTP adapters and worker processes exit with code zero after SIGINT. |
| Express, Fastify, TCP | `npm run test:transports` | Three passing requests, both processes exit. |
| Apollo and Mercurius | `npm run test:graphql` | Two passing mutations, adapters close. |
| Orders, approval, external signals, children, pages, tracking, async completion, schedules and named routing | `npm run test:full` | Nine tests pass, schedules deleted, worker pools drained. |
| Local administrative operations and Nexus | `npm run test:operator` | One test passes, temporary endpoint removed. |
| Cloud configuration | `npm run test:cloud` | Skips unless all three test settings are present. See [credentials](../docs/operations.md). |

Run `npm run full:down` to stop Full. Closed histories remain until server retention expires. Use `npm run build:sample` before running compiled files manually. For example, after `npm run bundle` use `node --test --test-name-pattern=compensation sample/dist/scenarios.js` to isolate the saga on Full.
