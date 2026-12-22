# 0.3.0 • Activity options and retries

`@Activity({name:'send', startToCloseTimeout:'30s', retry:{maximumAttempts:5}})` records SDK options. From a build script call `activityPolicies(Jobs)` from the worker entry with the decorated class. Serialize the map as a TypeScript literal, for example `export default {send: {startToCloseTimeout:'30s', retry:{maximumAttempts:5}}} as const`. Use JSON-safe values when generating source.

Inside the Workflow import only that literal and `proxyActivityContracts` from `@usex/nestjs-temporal/workflow`. Call `const jobs = proxyActivityContracts<{send(to:string):Promise<void>}>(policies)`. The SDK schedules each call with its own options. Regenerate and rebundle after edits. Plain @Activity names without policies remain available through ordinary proxyActivities. A Worker cannot change the policies of an already scheduled Activity.
