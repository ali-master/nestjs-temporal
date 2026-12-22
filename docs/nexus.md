# 0.8.0 • Nexus

Use the /nexus entry and nexus-rpc 0.0.3. Apply @NexusService(definition) to a Nest provider and @NexusOperation('get') to an async method accepting (context, input). Use a nexus-rpc service definition as the shared contract. Operation keys must match exactly. In registerWorkerAsync inject the provider and set `nexusServices:[nexusHandler(provider)]`. The adapter binds synchronous Nexus operation handlers to the Nest instance. Use native handlers for asynchronous Nexus operations. Endpoint provisioning remains an operator action.
