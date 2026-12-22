# 0.8.0 • Tenant routing

Register named roots and import `TemporalTenantModule.register({storeA:'east',storeB:'west'})`. Inject TemporalTenants and call client(authorizedTenant) for native access or workflow(authorizedTenant, feature) with the same typed settings as forFeature. Connections are shared within the application. Unknown or disabled tenants fail without a fallback. Resolve tenant identity from your authenticated principal. The mapping is routing, not access control. Set namespaces and Worker registration names explicitly.
