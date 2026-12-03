# Local development

Run `npm ci` at the repository root. Start the services with `npm run full:up` and `npm run lite:up`. Each command waits up to 180 seconds for health after Compose starts the services. Both configurations bind host ports to IPv4 loopback and require no environment file.

| Project | Service | Port override | Persistent volume |
| --- | --- | --- | --- |
| usex-temporal-full | gRPC `localhost:7233`, [UI](http://127.0.0.1:8233), [Prometheus](http://127.0.0.1:19090) | FULL_PORT, FULL_UI, FULL_METRICS | usex-temporal-full_pg |
| usex-temporal-lite | gRPC `localhost:7234`, [UI](http://127.0.0.1:8234) | LITE_PORT, LITE_UI | usex-temporal-lite_sqlite |

Use the same overrides throughout the session, for example `export LITE_PORT=17234 LITE_UI=18234`. The sample and smoke commands use these values. Use the default Full port for the literal README test. Avoid overriding the Compose project names.

Full follows the [PostgreSQL operations example](https://github.com/temporalio/temporal-server-operations/tree/main/compose). PostgreSQL 16.11 runs privately with a local-only demo password. The 1.33.0 admin tools create and migrate separate temporal and temporal_visibility databases using the v12 schema directories. SQL visibility requires no Elasticsearch. Server 1.33.0 exports internal metrics at port 8000, scraped every five seconds by Prometheus 3.5.1. UI 2.61.0 listens on 8080 inside Compose. The admin service keeps CLI 1.11.0 available.

Lite uses the official 1.11.0 CLI dev server with SQLite, embedded Server 1.33.0 and UI 2.61.0. It listens internally on 7233 and 8233. Both stacks provide namespaces `default` and `second` and a Keyword search attribute `OrderRef` in default. Full enables development cache refresh for search attributes. Keep this setting out of production.

```sh
npm run smoke:full
npm run smoke:lite
docker compose exec admin temporal operator cluster health
docker compose exec admin temporal operator namespace list
docker compose exec admin temporal operator search-attribute list -n default
docker compose -f compose.lite.yml exec temporal temporal operator cluster health
```

Smoke tests check both namespaces, the attribute, UI status and the Full scrape target, then run a compiled workflow and print `Hello, Ada!`. In Prometheus query `up{job="temporal"}` and expect 1. Inspect `docker compose logs schema admin temporal` if bootstrap fails. SQL migrations can be repeated. Namespace visibility may lag creation, so the admin script retries before registering attributes.

Use `npm run lite:down` and `npm run full:down` to remove containers and networks while keeping named volumes. Do not remove the volumes during normal cleanup. These are development services with unauthenticated endpoints. Use dedicated infrastructure with authentication, backups, retention policies and operational monitoring for production. There is no labs overlay or local Cloud switch.

## Samples and adapters

Run `npm run sample:full` or `npm run sample:lite` for the combined greeting. Run `npm run test:full` or `npm run test:lite` to execute the nine scenarios from `sample/src/scenarios.ts`. They use unique queues, workflow IDs and schedules, assert results and close the application context. The same process also routes a second named client into another namespace.

For separate processes, use `npm run sample:worker` and `npm run sample:api` in separate terminals, then `curl -X POST http://127.0.0.1:3000/hello`. Expect `Hello, Ada!`. Pass `-- localhost:7234 greetings fastify` to the API script and `-- localhost:7234 greetings` to the worker for Fastify on Lite. Stop both with Ctrl+C. Run `npm run test:standalone` to verify both adapters and shutdown on ephemeral HTTP ports. Load the Nest core before adapters to avoid hybrid module initialization errors.

Run `npm run test:transports` for Express, Fastify and Nest TCP or `npm run test:graphql` for Apollo on Express and Mercurius on Fastify. Append `-- localhost:7234` for Lite. Each command starts its own worker, sends real loopback requests to disposable servers, closes them and checks child process exit codes. The GraphQL project is isolated to keep its compiler and optional peers away from the core package.
