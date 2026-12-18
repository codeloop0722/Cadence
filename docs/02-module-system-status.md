# 交付节点 ②：模块管理、扩展点与资源释放

> 状态：已实现，自动化验收通过；已在真实 DSH 宿主完成热重启和旧账号数据兼容检查。  
> 范围：P1 的第二小步。此文件保留节点 ② 交付时的范围与结果；后续节点 ③ 已另行交付，见 [03-backup-restore-status.md](03-backup-restore-status.md)。节点 ④ 的 reflection 业务尚未实现。

## 文件树

只列本节点新增或实质修改的文件；省略未改动的节点 ① 文件和构建产物。

```text
Cadence/
├── docs/
│   ├── 01-foundation-status.md
│   └── 02-module-system-status.md        # 本文件
├── module-template/
│   ├── manifest.json                     # 合法的示例模块契约
│   ├── README.md                         # 复制与接入说明
│   ├── migrations/001_init.sql            # 示例模块自己的库表
│   ├── server/index.js                   # register(ctx)、路由、服务、清理
│   └── client/index.js                   # slot 注册与清理
├── packages/
│   ├── kernel/
│   │   ├── migrations/
│   │   │   ├── 001_core_auth.sql          # 未修改
│   │   │   └── 002_modules.sql            # modules / module_migrations
│   │   └── src/
│   │       ├── modules.js                 # 模块管理器、网关、运行时与 purge
│   │       ├── manifest.js                # manifest 校验、core 版本兼容
│   │       ├── slots.js                   # slot registry 与白名单校验
│   │       ├── app.js                     # 管理 API、slot API、鉴权与网关挂载
│   │       ├── dsh-entry.js               # 宿主加载版本 0.2.0
│   │       └── host.js                    # 兼容导出，版本 0.2.0
│   ├── web-client/src/
│   │   ├── api.ts                         # 模块 API 类型与调用封装
│   │   └── App.tsx                        # 已登录首页读取并展示扩展点/运行状态
│   └── dsh-plugin/
│       ├── index.js                       # Node 宿主半包，版本查询 0.2.0
│       ├── client.js                      # 重新构建
│       └── README.md                      # 当前范围说明
└── tests/
    ├── node1.integration.test.js          # 节点 ① 回归，共 4 项
    └── node2.integration.test.js          # 节点 ② 验收，共 7 项
```

## 已实现范围

- 启动和 `discover` 扫描 `<dataDir>/modules/*/manifest.json`，校验并登记模块；无效模块持久化为 `invalid` 并保留明确的 `error`。
- 模块生命周期 `discovered → enabled → disabled → enabled`，以及 `uninstall`（保留数据与迁移记录）和需要二次确认的 `purge`。
- 最多 **4** 个同时启用，按数据库中 `state='enabled'` 计数；禁用释放名额。
- 每个模块可拥有独立的 `modules/<id>.db`，由内核打开并把句柄交给模块；模块自己的迁移按顺序执行并记录校验和。
- 模块路由只允许注册在自身 `apiPrefix` 下，经鉴权后的统一 `/api/v1/m/<id>/*` 网关分发。禁用/卸载后路由立即不可达。
- slot registry：只允许 `nav.primary`、`page.<moduleId>`、`settings.section.<moduleId>`、`dashboard.widget`；必须先声明再注册。
- `ctx.services.provide/get`：服务按模块提供方状态可见，不返回全局跨模块依赖缓存；提供方禁用后调用方每次 `get` 都会得到明确的 `SERVICE_UNAVAILABLE`。
- `register(ctx)` 返回的 `dispose()` 和 `ctx.onDispose(fn)` 都被收集，逆序执行；清理后移除服务、slot、路由、运行时与数据库句柄。
- 禁用流程：先置为 draining，拒绝新的模块请求 → 等待在途请求完成 → 逆序清理 → 移出注册表 → 关闭模块库句柄 → 标记 `disabled`，业务数据和迁移记录保留。
- `setupCredentialFile` 仍然只在需要首次设置时返回**路径字符串**，不返回凭据内容、哈希或账号密码。节点 ① 的认证契约未放宽。

## SQL schema

新增迁移只有 `packages/kernel/migrations/002_modules.sql`；`001_core_auth.sql` 没有改动。迁移调度会把已应用版本记入 `schema_version`。

```sql
CREATE TABLE modules (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  version       TEXT NOT NULL,
  core          TEXT NOT NULL,
  api_prefix    TEXT NOT NULL,
  data_file     TEXT NOT NULL,
  manifest_json TEXT NOT NULL,
  state         TEXT NOT NULL CHECK (state IN ('discovered', 'invalid', 'enabled', 'disabled')),
  error         TEXT NULL,
  discovered_at TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE INDEX modules_state_idx ON modules(state);

CREATE TABLE module_migrations (
  module_id  TEXT NOT NULL,
  version    INTEGER NOT NULL,
  filename   TEXT NOT NULL,
  checksum   TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  PRIMARY KEY (module_id, version)
);

CREATE INDEX module_migrations_module_idx ON module_migrations(module_id);
```

### 模块库约定

- `dataFile` 必须**精确等于** `modules/<id>.db`；拒绝绝对路径、`..`、子目录、别的模块文件名和重叠路径。模块只能通过 `ctx.db` 使用自己的库，不能拿到 `core.db` 或其他模块库。
- 内核以 WAL 打开模块库，设 `foreign_keys=ON`、`synchronous=FULL`、`busy_timeout=5000`。`-wal`、`-shm` 属于该模块。
- 启用时执行未应用的迁移；每个迁移的 SQL 与该模块库事务一起提交，然后写入 `module_migrations`（版本、文件名、SHA-256 校验和、时间）。
- 已应用的迁移不能改写或从声明中删去；出现不一致时拒绝启用并报 `MIGRATION_HISTORY_MISMATCH`，不删除已有数据。
- `uninstall` 只解除注册：保留模块库、`-wal/-shm`、`module_migrations`；之后可以重新启用。`purge` 才会在备份并校验后删除这些文件及该模块的迁移记录，且不会进行跨模块删除。
- 示例脚手架的 `migrations/001_init.sql` 只属于复制后的业务模块；本节点没有 `reflection` 模块，也没有创建 `reflection.db`。

## API 契约

所有错误统一为 `{ "error": { "code", "message" } }`。除 `/health`、首次设置相关本地接口和 `/api/v1/auth/login` 外，下面所有 `/api/v1/*` 管理接口都必须带有效 `Authorization: Bearer <token>`；未登录返回 401。

### 管理与扩展点接口

| 方法与路径 | 请求体 | 成功响应 / 语义 |
|---|---|---|
| `GET /api/v1/modules` | — | `{ modules, enabledCount, maxEnabled }`；启动时已自动 discover |
| `GET /api/v1/modules/:id` | — | `{ module }`；不存在为 404 `MODULE_NOT_FOUND` |
| `POST /api/v1/modules/discover` | — | 重新扫描目录并返回最新 catalog；失败的模块以 `invalid` 留在列表里 |
| `POST /api/v1/modules/:id/enable` | — | `{ module }`；仅允许 `discovered`/`disabled`；重复启用、非法状态、超名额分别报错 |
| `POST /api/v1/modules/:id/disable` | — | `{ module, cleanupErrors }`；模块变为 `disabled`，路由和 slot 已移除；`cleanupErrors` 报告清理异常但不会把数据删掉 |
| `POST /api/v1/modules/:id/uninstall` | — | `{ module, dataRetained: true, cleanupErrors }`；若原为 enabled 先停用，数据和迁移记录保留 |
| `POST /api/v1/modules/:id/purge/prepare` | — | `{ moduleId, confirmationToken, expiresAt, dataFile, backupDirectory }`；不允许对 enabled 模块直接发起；确认令牌默认 5 分钟有效 |
| `POST /api/v1/modules/:id/purge` | `{ "confirmationToken": "...", "confirmModuleId": "<id>" }` | `{ moduleId, purged: true, backupPath, backupIntegrity: "ok" \| null, deleted: [...], module }`；无数据文件时 `backupPath:null, backupIntegrity:null` |
| `GET/POST/PUT/PATCH/DELETE /api/v1/m/<id>/*` | 由模块路由定义 | 先经过统一登录鉴权，再只分发给当前活跃模块自己的路由；模块未启用或路由不存在返回 404 |
| `GET /api/v1/slots` | — | `{ slots }`；仅含当前活跃模块已提交的扩展点 |
| `GET /health` 等节点 ① 接口 | — | 保持原契约；`/setup/status` 的 `setupCredentialFile` 只含路径 |

`module` 摘要包含：`id, name, version, core, apiPrefix, dataFile, state, error, active, runtimePhase, uiSlots, permissions, provides, consumes, migrations, discoveredAt, updatedAt`。

`purge` 的确切约束：

1. 确认令牌一次性使用、绑定模块 ID、有有效期；缺令牌或 `confirmModuleId` 不匹配直接拒绝。
2. 先通过 SQLite backup API 把模块库备份到 `<dataDir>/backups/module-purge/`，备份文件做 `PRAGMA integrity_check = ok`。
3. 备份失败或校验失败时返回 `MODULE_PURGE_BACKUP_FAILED`，不删除任何模块文件、不删迁移记录。
4. 只有备份校验通过后，才删除 `modules/<id>.db` 及其 `-wal`、`-shm`，并删除 `module_migrations` 中该模块的记录；其余模块、`core.db`、其他文件不动。

### 常见管理错误码

| 情形 | 错误码（HTTP 以统一响应为准） |
|---|---|
| manifest 缺字段 / 字段非法 / 不兼容 core | `MANIFEST_INVALID`，`MANIFEST_FIELD_*`，`INCOMPATIBLE_CORE`，`INVALID_CORE_RANGE`，`MODULE_ENTRY_MISSING`，`MODULE_MIGRATION_MISSING`，`SLOT_NOT_ALLOWED`，`UNLISTED_MODULE_MIGRATION` |
| 启用前 manifest 的 `id`/`apiPrefix`/`dataFile` 与登记记录不一致 | `MODULE_MANIFEST_MISMATCH`；模块标记 `invalid` |
| 容量、状态、清理问题 | `MODULE_LIMIT_REACHED`，`MODULE_ALREADY_ENABLED`，`MODULE_NOT_ENABLED`，`MODULE_NOT_ACTIVE`，`MODULE_STATE_INVALID`，`MODULE_INVALID`，`MODULE_DRAIN_TIMEOUT` |
| 已有迁移被改写或缺失 / 执行失败 | `MIGRATION_HISTORY_MISMATCH`，`MODULE_MIGRATION_MISSING`，`MODULE_MIGRATION_FAILED` |
| 服务调用方未声明、提供方未启用 | `SERVICE_NOT_DECLARED`，`SERVICE_UNAVAILABLE`；提供方停用后 `get(name)` 明确抛 503 `SERVICE_UNAVAILABLE` |
| 路由或 slot 冲突 / 未声明 | `ROUTE_INVALID`，`ROUTE_CONFLICT`，`SLOT_NOT_ALLOWED`，`SLOT_DESCRIPTOR_INVALID`，`SLOT_CONFLICT` |
| 清理函数非法 | `MODULE_DISPOSE_INVALID` |
| purge 确认无效 | `PURGE_CONFIRMATION_REQUIRED`，`PURGE_CONFIRMATION_INVALID`，`PURGE_CONFIRMATION_EXPIRED` |

## 模块开发契约

### manifest

必填：`id, name, version, core, apiPrefix, dataFile, migrations, server, client, uiSlots, permissions, provides, consumes`。

- `id` 为小写字母开头、1–32 位小写字母/数字/连字符，且等于目录名。
- `version` 是 semver（如 `1.0.0`）；`core` 是内核兼容 semver 范围（支持 exact/partial/x、`^`、`~`、比较符、空格 AND、`||` OR）。
- `apiPrefix` 精确为 `/api/v1/m/<id>`；`dataFile` 精确为 `modules/<id>.db`。
- `server`、`client` 精确为 `server/index.js`、`client/index.js`。
- `migrations` 是非空升序连续 `001_`、`002_`… 文件名；目录里不能有未声明的 `.sql`，也不能缺声明文件。
- `uiSlots` 只能包含白名单位置：`nav.primary`、`dashboard.widget`、`page.<id>`、`settings.section.<id>`。
- `permissions`、`provides`、`consumes` 是去重字符串数组；同一服务不能同时出现在自己的 `provides` 与 `consumes`。

### 模块服务端 `register(ctx)`

可用能力：

- `ctx.db`：仅本模块 SQLite 句柄。
- `ctx.router`：`get/post/put/patch/delete(path, handler)`、`add(method, path, handler)` 或 `route({ method, path, handler })`；相对挂载到自身 `apiPrefix`，支持 `:param`。
- `ctx.services.provide(name, value)` / `ctx.services.get(name)`；只能提供/消费 manifest 声明的服务，运行时按提供方是否 active 判断。
- `ctx.config`：只读模块配置。
- `ctx.logger`：带模块前缀的日志门面。
- `ctx.onDispose(fn)`；`register` 自身也可以返回清理函数。所有清理函数逆序执行。

### 模块客户端 `register(ctx)`

- `ctx.slot.register(slotName, { id?, label, title?, description?, order? })`；只能注册 manifest 声明的白名单位置，描述须合法，重复 ID 报冲突。注册先暂存，整个模块（server + client）都成功后才对外发布。
- `ctx.onDispose(fn)`，或由 `register` 返回清理函数。禁用时 slot 与运行时一起移除，调用方界面重新拉取 `GET /api/v1/slots` 后看不到它。

## 随附脚手架

`module-template/` 可整体复制到 `<dataDir>/modules/<new-id>/` 后修改 `manifest.json` 的 `id`（以及 `apiPrefix`、`dataFile` 对应字段）使用。示例模块：

- manifest 声明 `provides: ["example.notes"]` 以及四个允许的 slot：`nav.primary`、`page.example`、`settings.section.example`、`dashboard.widget`。
- server 注册 `GET /notes`、`POST /notes`（模块网关下为 `GET/POST /api/v1/m/<id>/notes`），提供 `example.notes` 服务，并同时演示返回 `dispose()` 与 `onDispose`。
- client 注册四个 slot，并演示如何用 `AbortController` 做清理。
- 本节点的自动化测试使用这个模板的真实副本验证发现、启用、访问、slot、禁用、卸载、purge 与重新启用。

## 验收结果

执行命令（工作目录 `F:\dshworkspace\Cadence`）：

```powershell
pnpm test
pnpm typecheck
pnpm build
```

最终结果：`pnpm test` **11/11 通过**（节点 ① 回归 4 项 + 节点 ② 7 项），`pnpm typecheck` 通过，`pnpm build` 通过。测试输出中仅有 Node `node:sqlite` 的实验 API 警告和脚手架故意打印的清理路径提示，不是失败。

### 对照重点

| 验收点 | 覆盖方式与结果 |
|---|---|
| 最多四个启用名额 | 自动测试启用四个合法模块达到上限；第五个被拒 `MODULE_LIMIT_REACHED`；禁用其中一个后名额释放，第五个可以启用。计数依据是 `state='enabled'`。 |
| 禁用后资源真正释放 | 测试模块在启用时创建定时器、事件监听器、打开的文件描述符，并注册 slot、服务和慢请求路由。禁用后实际确认定时器不再回调、监听器被移除、文件描述符已关闭、模块库句柄关闭、网关路由 404、slot 消失；`cleanupErrors` 为空。 |
| 提供方停用后明确报错 | 使用单元级 `ModuleManager` 测试两个模块：消费方在提供方启用时能获取服务；提供方进入 draining/disabled 后消费方不缓存旧实例，重新 `get` 得到 503 `SERVICE_UNAVAILABLE`。再次启用后能重新获取。 |
| 坏模块不影响其他模块 | 一个 manifest 损坏/契约非法的目录被登记为 `invalid`，有可查询错误原因；其余合法模块仍可列出、启用、访问。启用时被篡改身份的模块也被拒绝并保留为 `invalid`。 |
| 禁用保留数据 | 启用后写入模块库的示例数据在禁用、卸载后仍存在；重新启用后路由恢复并可读到。 |
| `dataFile` 严格性 | manifest 校验拒绝绝对路径、`..`、子目录和别的模块名；只接受 `modules/<id>.db`。 |
| 启停生命周期 | 启用后路由可达、slot 出现；禁用后路由 404、slot 消失、数据和迁移记录保留；uninstall 保留数据与历史；重新 discover/enable 可恢复。 |
| purge 二次确认与备份 | 无确认或错误确认被拒；prepare 发一次性确认；备份文件落盘并 `integrity_check=ok`；删除目标模块库及 `-wal/-shm` 与迁移记录，其他模块和自己的数据不受影响。 |
| 坏包/非法修改隔离 | 已应用迁移被改写时启用被拒并报 `MIGRATION_HISTORY_MISMATCH`，原有数据、迁移记录保留；恢复原文件后可重新发现并成功启用。 |
| 迁移 002 不修改 001 | 测试构造只有节点 ① schema 的旧 `core.db`，升级后 `schema_version=[1,2]`，原有用户/数据保留，并新增 `modules`、`module_migrations`。真实的旧数据也完成了相同升级，已有账号仍可登录。 |
| setupCredentialFile 只返回路径 | `/setup/status` 在 `setupRequired=true` 时仅把 `setupCredentialPath` 作为 `setupCredentialFile` 返回；不返回一次性凭据文本。凭据文本只在允许来源 + 显式确认的 `/local/setup-credential/reveal` 中返回。 |

### 自动化测试清单（`tests/node2.integration.test.js`）

1. manifest 契约、semver 兼容、严格 `dataFile` 与允许的 slot。
2. 模板发现、真实网关、slot、跨重启持久启用、禁用、卸载、备份后 purge、重新启用。
3. 四个启用名额按状态计数，并由 disable 释放。
4. 无效模块隔离、坏契约拒绝、动态 discover 与启用前身份核对。
5. 提供方状态、每次 fresh lookup、在途请求 draining、定时器/监听器/文件句柄清理。
6. `002` 对既有节点 ① `core.db` 的升级且不碰旧数据。
7. 已应用模块迁移不可变，被拒修改保留数据，恢复后可重新启用。

### 真实 DSH 宿主检查

- 不删除任何既有用户数据。真实默认数据目录已有 `Joseph` 账号；本节点的 `002` 迁移在其 `core.db` 上升级成功，`schema_version` 为 `[1,2]`，用户和已有会话保留。
- 重新加载 DSH 宿主半包后，真实 `http://127.0.0.1:4318` 上 `/api/v1/auth/me`、`/api/v1/modules`、`/api/v1/slots` 均返回 200；已登录界面重新打开正常，没有扩展点刷新错误。
- 诊断用临时会话只在 `finally` 中删除，不写回既有账号；未在真实用户数据目录安装或 purge 任何示例模块。已清理一次性验收脚本。

## 本节点明确未做

- 节点 ③：备份/恢复/维护锁/原子替换/orphan/恢复时全库关闭与回滚。
- 节点 ④：`reflection` 模块、反思 CRUD、维度筛选、锚点相关表/接口。
- 任何 P2–P5 功能、远程安装、热插拔、插件市场、提醒、其他三个核心业务模块。

以上是节点 ② 交付时的边界，不是当前进度。节点 ③ 已在用户确认节点 ② 后另行实现和验收；本节点没有提前实现节点 ③ 或节点 ④。
