# 0.8.0 • Scoped providers

Opt in with both `@Activities({scope:'request'})` and `@Injectable({scope:Scope.REQUEST})`. Register the class once under its own token. Every Activity attempt receives a fresh Nest context including request-scoped dependencies. Inject REQUEST to access the SDK activity info or inject TemporalActivityContext. No HTTP request, session or incoming headers are implied. Never log the full info object. Default Activity registration still requires a singleton.
