# Cadence 模块模板

复制此目录到数据目录的 `modules/<id>/`，把 `example`、`example.notes` 等标识
替换成自己的模块 id 与服务名。目录名、`manifest.id`、`apiPrefix` 与
`dataFile` 必须互相对应。启用后内核会：

1. 校验 manifest、入口与迁移；
2. 打开 `modules/<id>.db`，只执行尚未记录在 `module_migrations` 的迁移；
3. 调用 `server/index.js` 的 `register(ctx)`；
4. 调用 `client/index.js` 的 `register(ctx)`，发布 manifest 中声明的 slot；
5. 将该模块的 `/api/v1/m/<id>/*` 路由接入受认证保护的网关。

`ctx.db` 只属于本模块；不得直接打开 `core.db` 或其他模块库。每次请求通过
`ctx.services.get(name)` 获取依赖，不缓存该实例。`register(ctx)` 返回的函数与
`ctx.onDispose(fn)` 注册的回调会在禁用时逆序执行。已应用的迁移文件不可改写。
