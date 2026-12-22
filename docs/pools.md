# 0.8.0 • Dynamic Workers

Import TemporalWorkerManagerModule from /worker once with a root and inject TemporalWorkerManager. After bootstrap call `await pools.start({name:'east', taskQueue:'orders', workflowsPath})`. get(name) and list() cover dynamic pools. Await stop(name) before reusing a name. The lifecycle registry protects static pool names and shuts down active Workers before connections. Use only trusted deployment configuration. Do not select module paths from request input.
