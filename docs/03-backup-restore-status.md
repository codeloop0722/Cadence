# 交付节点 ③：备份、恢复与维护通道

> 状态：已实现，自动化验收 **20/20 通过**；真实 DSH 桌面宿主已加载本节点代码，并在既有 `Joseph` 账号上通过界面实际创建、列出了一份备份。  
> 范围：P1 的第三小步，仅备份、恢复、维护锁、同文件系统替换/回滚、orphan 数据与最小备份界面。`reflection` 业务（节点 ④）和任何 P2–P5 功能没有在本节点实现。
>
> **明确边界**：不实现持久化恢复状态机、崩溃后启动时自动恢复，也不承诺断电/进程被杀时原子提交。本节点保证的是运行中的普通失败（校验失败、主动抛出的替换失败、重新打开失败）不覆盖现有数据或立即回滚；回滚本身也失败时明确报错并保留证据。
>
> **后续变更（首次恢复修复）**：新机器尚无账号时，允许通过 `POST /local/restore` 凭本机一次性设置凭据恢复另一台电脑的备份，恢复后直接使用备份里的原账号登录。正常的 `/api/v1/backups`、列表、下载、`/api/v1/restore` 仍全部要求 Bearer 登录；首个账号存在后首次入口永久关闭。

## 文件树

只列本节点新增或实质修改的文件；节点 ①/② 的认证、模块管理、slot、模板源码未改写。

```text
Cadence/
├── docs/
│   └── 03-backup-restore-status.md        # 本文件
├── packages/
│   ├── kernel/
│   │   ├── package.json                   # fflate 0.8.2，用于 ZIP
│   │   ├── migrations/                    # 无新迁移：001、002 均未修改
│   │   └── src/
│   │       ├── backup.js                  # MaintenanceService、ZIP 格式、恢复与回滚
│   │       ├── app.js                     # 备份/恢复 API、维护门、整栈关闭和重开
│   │       ├── database.js                # 供启动校验使用的核心迁移版本列表
│   │       ├── dsh-entry.js               # 内部缓存版本更新
│   │       └── host.js                    # 内部缓存版本更新
│   ├── web-client/src/
│   │   ├── api.ts                         # 备份列表/创建/下载/恢复调用与 ZIP 上传
│   │   ├── App.tsx                        # 备份与恢复面板、逐项下载、确认、恢复后重回登录
│   │   └── styles.ts                      # 备份面板与提示样式
│   └── dsh-plugin/
│       ├── index.js                        # 宿主半包缓存版本更新，仍为插件入口
│       ├── package.json                    # 本包版本 0.1.3
│       ├── client.js                       # 重新构建的 DSH 客户端
│       └── README.md                       # 当前范围与 token 说明更正
└── tests/
    └── node3.integration.test.js           # 本节点 9 项集成验收
```

根目录 `package.json` 增加 fflate 测试依赖；`pnpm-lock.yaml` 随依赖锁定更新。构建还重新生成了 `packages/web-client/dist/web/`，它是产物，不是第二份源码。

## 已实现范围

### 备份

- 备份只有手工 `manual` 与进程内定时 `scheduled` 两类；恢复前还会生成 `pre-restore` 安全备份。
- 对 `core.db`、`modules/*.db` 与 `orphan/*.db` 逐库使用 Node `node:sqlite` 的 SQLite **backup API** 生成快照，不直接复制活库文件。
- 每个快照单独执行 `PRAGMA integrity_check`；必须返回 `ok`，否则本次备份失败。
- 每个库计算字节长度与 SHA-256，连同元数据写入 `manifest.json`，再以 fflate 打包为 ZIP。
- 手工/定时备份在 `<dataDir>/backups/full/`，文件名 `cadence-backup-<13位毫秒>-<8位随机hex>.zip`；恢复前自动备份在 `<dataDir>/backups/pre-restore/`。
- 默认每 **24 小时**一次、每个目录保留最近 **14 份**。可通过宿主 `startCadenceHost` 的 `backupIntervalMs`、`backupRetention` 调整；当前界面只显示有效排程，不提供修改控件。定时器从宿主启动后开始计时、`unref`、不持久化，重启会重新开始计时，停机期间不补跑。
- 备份文件以独占新建方式落盘并尝试 `chmod 0600`；Windows 没有 POSIX 权限位时由账户目录 ACL 保护。备份位于 Cadence 数据目录内，不在 DSH 插件目录或会话日志中。
- 不归档模块源码、一次性设置凭据或 DSH 数据。备份包含的是数据库快照；恢复后要加载某个模块，目标环境仍须有对应的 `modules/<id>/` 来源目录。

### 恢复与维护通道

普通受保护请求先进入维护门；备份和恢复是维护操作。一次恢复按以下顺序执行：

1. 维护服务置 `active`；并发的备份/恢复请求返回 `409 MAINTENANCE_IN_PROGRESS`。新到的普通 API 请求返回 `503 MAINTENANCE_IN_PROGRESS` 与 `Retry-After: 1`，不入队、不等恢复完成后偷偷执行。
2. 等待已经进入的普通请求完成；默认等待上限 15 秒，超时返回 `503 MAINTENANCE_DRAIN_TIMEOUT`，不改数据。
3. 通过内核生命周期回调停止模块运行时并关闭全部数据库：先关闭所有已启用模块的库句柄，再关闭核心库。旧 `DatabaseSync` 句柄被关闭，`currentStack` 清空；没有绕过 `ModuleManager` 去直接替换活库。
4. 解压、校验、准备替换都发生在 `<dataDir>/.cadence-restore-*`，与正式数据处于同一文件系统。ZIP 解包拒绝未知条目、重复条目、目录、反斜杠、绝对路径和 `..`；只写入白名单路径。
5. 全部校验通过后，才调用 SQLite backup API 备份当前全部数据库到 `backups/pre-restore/`，并验证快照完整性。坏包校验阶段不会产生替换，也不会产生 `pre-restore` 备份。
6. 对暂存恢复包中的活动会话撤销：将恢复后 `core.db` 中 `revoked_at IS NULL` 的行改成当前时间的撤销标记，去掉暂存 WAL，使恢复后必须重新登录；即使备份里含有旧 token，也不能继续使用。
7. 准备安装文件：恢复包中每个模块库，只有目标数据目录仍存在同名模块来源目录时才放回 `modules/<id>.db`；来源目录缺失时移到 `orphan/<id>.db`，不创建模块、不加载、不删除。恢复包里已有的 orphan 条目继续保留。安装目标名冲突时 orphan 使用带随机后缀的新文件名。
8. Windows 上在句柄关闭后进行替换：先把现有受管文件（`core.db` 及 `-wal/-shm/-journal`、`modules/` 与 `orphan/` 中的数据库及附属文件）移到本次临时回滚目录，再用同文件系统的 `rename` 逐个装入新文件。不会搬走模块源码目录。
9. 调用 `ModuleManager.shutdown()` 后重新打开核心库、按迁移升级恢复出的 schema、重新扫描并只加载既有来源目录且 `state='enabled'`、兼容的模块。恢复时恢复出的模块 DB 自带的迁移历史必须与新打开的模块源码一致；不兼容或来源缺失的模块留在 invalid，数据和路由边界按节点 ② 处理。
10. 释放维护锁。认证服务、模块管理器及 API 路由闭包都指向新栈；旧会话已撤销，用户用恢复出的原密码重新登录。

### 失败与回滚

- ZIP 无效、manifest 无效或越界：`422 RESTORE_PACKAGE_INVALID`；大小/解压上限：`413 PAYLOAD_TOO_LARGE`；错误的 content type：`415 UNSUPPORTED_MEDIA_TYPE`。
- 校验和不符：`422 RESTORE_CHECKSUM_MISMATCH`；SQLite 损坏：`422 RESTORE_INTEGRITY_FAILED`；核心 schema 版本不受支持：`422 RESTORE_INCOMPATIBLE`。
- 校验失败或关闭/预备份失败时，恢复函数重新打开原栈，原 token 和原数据仍可用。
- 替换阶段、重新打开阶段任一普通异常：删除已装入的新文件，逆序还原移走的旧文件，重新打开原栈，返回 `500 RESTORE_FAILED`；原数据和登录状态保持可用。
- 若回滚本身有文件问题，或回滚后原数据仍打不开：返回 `500 RESTORE_ROLLBACK_FAILED`，保留 `.cadence-restore-*` 中的回滚文件和 `pre-restore` 安全备份作为人工恢复证据，**不声称自动成功**。
- 成功或已回滚的恢复会清理临时目录及备份临时目录；测试检查无 `.cadence-restore-*` / `.cadence-backup-*` 残留。

### 认证与上传边界

- `POST /api/v1/backups`、列表、下载、`POST /api/v1/restore` 全部要求 Bearer 登录，没有被列为例外；普通未登录请求仍由默认拒绝鉴权处理。
- 首次恢复例外：仅当本机尚无任何账号（`auth.isSetupRequired()`）时，`POST /local/restore` 接受 `application/zip` 原始字节，必须同时满足：请求 `Origin` 在 Cadence 允许来源内、带 `X-Cadence-Setup-Restore: 1`、带正确的本机一次性设置凭据 `X-Cadence-Setup-Credential`，并与创建账号共用 setup 限流。恢复成功后会消费凭据并重开数据库栈；此后任何请求（即使仍带旧凭据）都返回 `409 SETUP_ALREADY_COMPLETED`。正常 `/api/v1` 恢复接口不受影响，仍必须 Bearer 登录。
- 恢复路由只接受 `Content-Type: application/zip` 的原始字节；默认上传上限 64 MiB，解压后数据库总上限 256 MiB，manifest 上限 1 MiB，数据库条目最多 128；这些上限是内核选项，上传路由也有 Fastify `bodyLimit`。
- 手工备份和恢复都是本地回环服务上的操作；公开路径仅为 `/health`、`/setup/status`、`/local/setup-credential/reveal`、`/local/restore`、`/setup`、`/api/v1/auth/login`，其他 `/api/v1` 仍默认拒绝。首次恢复入口带三重本机约束，并在首个账号存在后永久关闭。

## API 契约

以下路径均以默认 `http://127.0.0.1:4318` 为例，全部在 `/api/v1` 下。错误沿用 `{ "error": { "code", "message" } }`。维护相关错误可带 `Retry-After`。

| 方法与路径 | 请求 | 成功响应 |
|---|---|---|
| `POST /api/v1/backups` | 无请求体；手工备份 | `201 { "backup": { id, filename, kind: "manual", createdAt, sizeBytes, sha256, databases: [{ kind, id, path, sizeBytes, sha256 }] } }`。`databases[].integrity` 是生成时内部校验字段，不在 POST 的返回投影中；ZIP 的 manifest 中有它。 |
| `GET /api/v1/backups` | 无 | `200 { backups: [{ id, filename, createdAt, sizeBytes, source }], schedule: { intervalMs, retentionCount, running } }`。`source` 为 `backup` 或 `pre-restore`；合并两目录并按创建时间倒序。 |
| `GET /api/v1/backups/:filename/download` | 无；文件名须匹配 `cadence-backup-<13位数字>-<8位hex>.zip` | `200` 原始 ZIP 字节，`Content-Type: application/zip`、`Content-Disposition: attachment; filename="…"`、`Content-Length`。可下载普通备份与恢复前安全备份；不存在或名字不匹配 `404 BACKUP_NOT_FOUND`。 |
| `POST /api/v1/restore` | 原始 `application/zip` 字节 | `200 { restored: true, reloginRequired: true, preRestoreBackup: { id, filename, createdAt, sha256 }, orphaned: [{ moduleId, originalDataFile, orphanedTo }] }`。旧客户端 token 从此全部失效。 |

常见错误码：

| HTTP | code | 含义 |
|---|---|---|
| 401 | `UNAUTHENTICATED` | 没带有效会话就调用上述 API |
| 404 | `BACKUP_NOT_FOUND` | 下载目标不存在 |
| 409 | `MAINTENANCE_IN_PROGRESS` | 另一备份/恢复正在进行 |
| 413 | `PAYLOAD_TOO_LARGE` | 备份/恢复上传或解压后大小超出上限 |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | 恢复请求不是原始 ZIP |
| 422 | `RESTORE_PACKAGE_INVALID` | ZIP、manifest、路径、长度等结构/格式错误 |
| 422 | `RESTORE_CHECKSUM_MISMATCH` | 任一数据库的 SHA-256 与 manifest 不一致 |
| 422 | `RESTORE_INTEGRITY_FAILED` | 任一 SQLite 库不能通过完整性检查 |
| 422 | `RESTORE_INCOMPATIBLE` | 备份核心 schema 版本高于/不属于当前支持 |
| 500 | `BACKUP_FAILED` | 创建备份失败（含 SQLite 备份/完整性检查或包大小） |
| 500 | `RESTORE_CLOSE_FAILED` | 关库/模块关闭阶段报告异常，未替换数据 |
| 500 | `RESTORE_FAILED` | 替换/重开失败且已回滚并恢复原栈 |
| 500 | `RESTORE_ROLLBACK_FAILED` | 回滚本身不完整，保留现场供人工处理 |
| 503 | `MAINTENANCE_IN_PROGRESS` / `MAINTENANCE_DRAIN_TIMEOUT` | 普通请求撞上维护锁 / 等待在途超时 |

## SQL 与备份格式

### SQL schema

本节点**没有新增或修改任何 SQL 迁移**。节点 ① 的 `001_core_auth.sql` 与节点 ② 的 `002_modules.sql` 原样保留；升级后的实际 `schema_version` 为 `[1, 2]`，并调整核心已有 `sessions` 数据，使恢复出的会话失效：

```sql
-- 已存在的表/列，不是新增迁移：
-- sessions(token_hash PRIMARY KEY, user_id, created_at, expires_at, revoked_at NULL)
-- 恢复暂存库在安装前执行等价于：
UPDATE sessions
SET revoked_at = '<恢复操作当前时间的 ISO 文本>'
WHERE revoked_at IS NULL;
```

备份文件的清单、来源标记和排程是 ZIP 元数据或进程状态，不新建核心表；每个模块自己的迁移历史仍是该模块 DB 的 `module_migrations`，核心的模块记录仍是 `modules`，由其原有 lifecycle 约束处理。

### ZIP 内容

```text
cadence-backup-<epochMs>-<randomhex>.zip
├── manifest.json
├── core.db
├── modules/<id>.db        # 存在才收录，每个有效文件名一个
└── orphan/<id>.db         # 已保留的 orphan 才收录
```

`manifest.json` 结构：

```json
{
  "format": "cadence-backup",
  "version": 1,
  "createdAt": "2026-12-18T03:36:27.389Z",
  "createdBy": { "name": "Cadence", "coreVersion": "1.0.0" },
  "databases": [
    {
      "kind": "core",
      "id": "core",
      "path": "core.db",
      "sizeBytes": 61440,
      "sha256": "<数据库文件字节的 64 位小写 hex>",
      "integrity": "ok"
    }
  ]
}
```

实际归档还列出各模块或 orphan 条目。`sizeBytes`/`sha256` 针对 ZIP 中解压出的数据库字节，不是 ZIP 自身。`createdBy.coreVersion` 是创建备份的内核契约版本；恢复兼容性实际依据恢复出的 `schema_version` 迁移版本。归档不含 `-wal/-shm`；它们属于 SQLite 句柄生命周期，由 backup API 生成一致快照并在恢复后重新创建、必要时清理。

## 最小界面

- 登录后侧栏新增「备份与恢复」。显示当前排程、立即备份、备份文件列表、来源标签（备份副本 / 恢复前自动备份）和逐项下载。
- 选择本地 `.zip` 后先检查、再显示二次确认；恢复中展示忙碌状态并禁用重复操作。错误按 API 返回展示，含维护中/包无效/回滚失败等。
- 恢复成功后客户端清除自身 token 与用户状态，回到登录页，提示安全备份文件名与 orphan 数量；用户必须重新输入原用户名密码。**不会**把恢复出的旧会话 token 写回浏览器。
- 界面没有伪造的恢复成功、没有假数据卡片，也没有在本节点加入反思、锚点、提醒或统计功能。

## 验收结果

在 `F:\dshworkspace\Cadence` 执行：

```powershell
pnpm test
pnpm typecheck
pnpm build
```

最终结果：**20/20 通过**（节点 ① 4 项回归 + 节点 ② 7 项回归 + 节点 ③ 9 项验收），`pnpm typecheck` 通过，Vite 与 DSH 客户端构建通过。测试中的 `node:sqlite` ExperimentalWarning 和模板故意打印的清理提示不是失败。本机为 Windows；测试直接使用真实文件系统、回环 HTTP、SQLite 和模块模板，不是 mock 文件复制。

### 节点 ③ 九项验收

| # | 场景 | 断言与结果 |
|---|---|---|
| 1 | 备份 API、ZIP 合约、校验和、保留与默认排程 | 未登录被拒；手工备份 201；ZIP 的 manifest/格式/版本/每库长度、SHA-256、`integrity=ok` 正确；下载字节的 SHA 等于创建响应；保留数 2 时第三份后只留 2；默认 `86400000ms`、14 份、`running` 有效。 |
| 2 | 完整恢复、数据回退、重新登录、重载已启用模块 | 用模板真实启用并写入 `snapshot-A`，制作备份；之后追加数据并创建第二个会话。恢复后旧 token 对 `/auth/me`、模块 API、模块网关均为 401；新密码登录得到新 token；列表仅剩 `snapshot-A`；模块仍 `enabled`、slot 和路由恢复；`schema_version=[1,2]`；`pre-restore` 可列出/下载且 SHA 与响应一致；无临时目录。修复后的句柄断言还记录了安装钩子执行时旧 core SQLite `isOpen=false`、旧模块 SQLite `isOpen=false`、旧 runtimes 为空、运行对象当时不暴露活句柄；恢复结束后运行对象指向新的打开句柄。 |
| 3 | 坏包不覆盖现有数据 | 非 ZIP、ZIP 路径穿越、篡改库字节（重签 manifest 以进入更深的校验）、损坏 SQLite、伪造不支持的 schema 版本分别被拒为对应错误。每次失败后原 token 仍可认证、原数据仍可读；不生成 pre-restore；无临时残留；原核心库 integrity 仍 `ok`；穿越没有写出数据目录。 |
| 4 | 替换中途普通失败立即回滚 | 注入 `afterInstall` 第二次调用抛错，恢复返回 `500 RESTORE_FAILED`。随后原登录仍有效、原数据可读、模块路由仍可用、旧文件恢复且完整性 `ok`，有 pre-restore 证据，无临时目录。 |
| 5 | 回滚本身失败时不谎报成功 | 注入回滚与重开失败，返回 `500 RESTORE_ROLLBACK_FAILED`，原因明确；保留 `pre-restore` 备份和 `.cadence-restore-*` 回滚证据（含原 `core.db`），不会假装已经恢复或自动完成。 |
| 6 | 维护门排空、拒绝新请求、串行备份 | 一个真实慢模块请求阻塞时，备份先置维护中并等待，不提前完成；期间普通模块 API 和模块网关收到 503 且 `Retry-After:1`，并发维护请求收到 409，`/health` 仍 200；释放慢请求后它先成功完成，备份才继续成功，之后普通请求恢复 200。 |
| 7 | 缺失模块数据 → orphan | 备份含已启用 `gone` 模块数据；删除模块来源目录并重启后它 invalid/路由 404。恢复把其 DB 移到 `orphan/gone.db` 并在响应列出映射；旧会话失效、重新登录后不加载该模块、无 slot/路由，原 `modules/gone.db` 不存在，orphan 可只读打开、完整性 `ok`、原有条目保留；下一份备份的 manifest 含 `kind:"orphan"`。 |
| 8 | 目标已有模块但 core 不兼容 → 保留不加载 | 备份后把该模块 manifest 改为不兼容 core，重启后 invalid；恢复报 `orphaned:[]`，不把库误归类 orphan；目标留存 `modules/future.db` 且数据可读、完整性 `ok`；无 slot/404。体现恢复后只加载现存且兼容的 enabled 模块。 |
| 9 | 超大恢复上传 | 配置较低测试上限后发送超限 ZIP，路由层返回 `413 PAYLOAD_TOO_LARGE`；原 token、数据、integrity 均正常，未进入关闭/更换，无临时目录或 pre-restore 文件。 |

### 真实 DSH 与真实数据检查

- 真实默认数据目录 `C:\Users\Administrator\dsh-reflect-data` 中已有用户 `Joseph`。本节点没有删除、覆盖、伪造或重装该账号；没有在真实目录并入演示模块。
- 本节点开发过程中发现活的 DSH 宿主仍缓存旧后半包：通过修改包入口文件的查询版本并保持入口路径为 `packages/dsh-plugin/index.js`，最终重载后实际 `/api/v1/backups` 返回 `200`，已包含手工备份和 `schedule:{intervalMs:86400000,retentionCount:14,running:true}`；`/api/v1/auth/me` 为既有 `Joseph`，`/api/v1/slots` 为 `200 []`，核心 `integrity_check=ok`，schema `[1,2]`，用户列表仍只有 `Joseph`，模块记录仍为空。
- 通过真实 DSH 桌面界面点开 Cadence、进入「备份与恢复」并点击「立即备份」，列表实际出现一份 `2026/12/18 11:36:27` 的备份副本，大小约 `2.0 KB`，文件在 `backups/full/`，接口报告的字节长度 2025。该备份是本次验收实际创建的唯一文件；之后的诊断会话均在 `finally` 删除。
- 真实界面验收发现并修复了一处前端文案 bug：创建响应是 `{backup:{…}}` 包装，最初界面却读取顶层字段，提示出现 `undefined（NaN MB）`；已按真实响应层级修正类型与取值、重新构建并进行全套回归。列表本身此前即能正确显示文件名/大小。
- **没有在真实 `Joseph` 数据上点击恢复**：那会撤销当前所有会话并要求输入其真实密码，不适合作为自动验收操作。恢复的完整成功、坏包、回滚、重新登录、模块重载与 orphan 路径由隔离临时目录的真实集成测试覆盖；真实宿主已确认的是新后端加载、认证兼容、列表/排程读取与界面手工备份。

## 本节点明确未做

- `reflection` 模块、反思录入/列表/编辑/删除/维度筛选、锚点表或接口（节点 ④ 起）。
- 定时参数的用户界面编辑或持久化、归档加密、离线恢复 CLI、跨机器同步。
- 进程被杀/机器断电后的启动级自动恢复、持久化恢复日志或双阶段事务补偿。
- 任何 P2–P5、提醒、全文搜索、统计、其他三个业务模块。

节点 ③ 交付到这里，等待用户确认后才进入节点 ④。
