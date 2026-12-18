# 交付节点 ①：本机宿主、界面外壳与账号安全

> 状态：已实现，已在真实 DSH 桌面窗口完成全流程验收。  
> 范围：P1 的第一小步，不是完整 P1，也不是完整产品。
> 后续进展：节点 ② 的模块管理与资源释放见 [02-module-system-status.md](02-module-system-status.md)，节点 ③ 的备份、恢复与维护通道见 [03-backup-restore-status.md](03-backup-restore-status.md)；下文保留节点 ① 交付当时的历史范围说明。

## 文件树

```text
Cadence/
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── docs/
│   └── 01-foundation-status.md
├── packages/
│   ├── kernel/
│   │   ├── package.json
│   │   ├── migrations/
│   │   │   └── 001_core_auth.sql
│   │   └── src/
│   │       ├── app.js              # Fastify 应用、本地接口、可信来源与 CORS
│   │       ├── auth.js             # 首次设置、密码、会话、限流
│   │       ├── database.js         # core.db 打开与迁移
│   │       ├── errors.js           # 统一错误响应
│   │       ├── rate-limit.js       # 登录/首次设置失败限流
│   │       ├── setup-credential.js # 一次性本机设置凭据
│   │       ├── standalone.js       # 独立启动入口
│   │       ├── dsh-entry.js        # DSH 宿主入口；带运行时模块版本
│   │       └── host.js             # 宿主入口的兼容导出
│   ├── web-client/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vite.config.ts
│   │   ├── index.html
│   │   ├── scripts/build-dsh.mjs
│   │   ├── src/
│   │   │   ├── api.ts              # API 请求与内存中 Bearer token
│   │   │   ├── App.tsx             # 首次设置、登录、已登录外壳
│   │   │   ├── dsh-entry.tsx       # 注册 DSH 的 launcher / overlay
│   │   │   ├── main.tsx            # 独立模式入口
│   │   │   └── styles.ts
│   │   └── dist/web/               # 构建后的独立界面
│   └── dsh-plugin/
│       ├── package.json
│       ├── index.js                # Node 宿主半包，启动/关闭 Cadence
│       ├── client.js               # 构建出的 DSH 客户端半包
│       ├── cordis.patch.yml
│       ├── icon.svg
│       ├── README.md
│       └── locale/
│           ├── en.json
│           └── zh.json
└── tests/
    └── node1.integration.test.js
```

## 本节点已经可用

- 从 DSH 桌面侧栏底部的 **Cadence** 入口打开独立界面。
- 本机宿主只监听 `127.0.0.1:4318`，数据独立保存在默认 `~/dsh-reflect-data/`，可用 `dataDir` 配置。
- 首次使用：在本机界面查看一次性设置凭据 → 设置用户名和密码 → 自动进入界面。
- 退出登录会撤销当前服务端会话；可用同一账号重新登录。
- 密码用 bcrypt 保存；会话使用高熵 opaque token，数据库只存 token 的 SHA-256。
- 登录与首次设置均有失败次数限制；请求正文大小有限制。
- 停用 DSH 插件会关闭 Cadence 宿主和界面入口，不会自动删除 Cadence 数据。
- 支持独立运行 `pnpm start`，以及构建静态前端。

## 本节点尚未实现（不要误认为已完成）

- 模块管理器、manifest 校验、迁移调度、slot registry、服务注册。
- `module-template` 脚手架、最多四个模块的启停/卸载/purge。
- 备份、恢复、维护锁、原子替换、orphan 处理。
- `reflection` 模块及其迁移；反思录入、列表、编辑、删除、维度筛选。
- 锚点、搜索、汇总、统计、归档或任何提醒。
- 当前只有 `core.db` 中的账号与会话，不存在业务数据库。

## API 契约

所有错误采用 `{ "error": { "code", "message" } }`。Bearer token 仅在内存中保存，不写入 `localStorage`。

| 方法与路径 | 鉴权 | 请求 | 成功响应 |
|---|---|---|---|
| `GET /health` | 否 | — | `200 { status: "ok", service: "cadence", apiVersion: "v1" }` |
| `GET /setup/status` | 可选 Bearer | — | `200 { setupRequired, authenticated, user, setupCredentialFile? }` |
| `POST /local/setup-credential/reveal` | 可信 Origin + 确认头 | `X-Cadence-Setup-Reveal: 1` | `200 { credential, createdAt, filePath }`；已设置时 `409 SETUP_ALREADY_COMPLETED` |
| `POST /setup` | 一次性本机凭据 | `{ credential, username, password }` | `201 { tokenType: "Bearer", token, expiresAt, user: { id, username } }` |
| `POST /api/v1/auth/login` | 用户名密码 | `{ username, password }` | `200`，响应结构同上 |
| `GET /api/v1/auth/me` | Bearer | — | `200 { user: { id, username } }` |
| `POST /api/v1/auth/logout` | Bearer | — | `204`；当前会话立即撤销 |

约束：

- 用户名去除首尾空白后 1–64 字符，不能包含控制字符；比较不区分大小写。
- 密码至少 8 个字符，UTF-8 编码不超过 72 字节。
- 仅允许创建第一个账号；成功后一次性凭据立即作废并从数据目录删除。
- 首次设置与登录的失败限流默认：同一来源/IP 60 秒内最多 5 次失败，超限 `429 TOO_MANY_ATTEMPTS` 并带 `Retry-After`。登录还按 `IP + 小写用户名` 分别计数。
- 默认会话有效期 7 天；退出后数据库 `revoked_at` 非空，token 不可再用。
- 设置凭据查看只接受白名单 Origin（DSH 桌面 `dsh-app://app`、当前 DSH Web 来源及显式配置的来源）。WHATWG 会把自定义 scheme 的 `.origin` 解析为字符串 `"null"`，因此桌面来源需显式规范化；相似来源 `dsh-app://evil` 不白名单、不返回 ACAO。
- `Authorization`、`Content-Type`、`X-Cadence-Setup-Reveal` 是允许的跨域请求头；CORS 预检最多缓存 600 秒。
- 未匹配的路由返回 404；未认证调用 `/api/v1/auth/me` 或 `/api/v1/auth/logout` 返回 `401 UNAUTHENTICATED`。

## SQL schema

数据库默认位置：`~/dsh-reflect-data/core.db`，启用 WAL、外键与 `synchronous=FULL`。

```sql
CREATE TABLE schema_version (
  version    INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  revoked_at  TEXT NULL
);

CREATE INDEX sessions_user_id_idx ON sessions(user_id);
CREATE INDEX sessions_active_idx ON sessions(expires_at) WHERE revoked_at IS NULL;
```

`schema_version` 由数据库打开逻辑创建；其余对象由 `001_core_auth.sql` 应用并记录版本 1。当前没有 `modules`、`module_migrations` 或多用户业务表；`user_id` 外键关系已为后续模块数据保留。

## 验收步骤

1. 在 DSH 插件设置确认 **Cadence** 已启用；点击左下角 **Cadence**。
2. 未创建账号时，应看到“创建你的本机账号”，输入框为空；点击“查看本机设置凭据”，只在本机界面显示一次性凭据。
3. 用该凭据填写用户名、密码、再次输入密码，点击“完成设置并进入 Cadence”；成功后应进入首页并显示当前用户名。
4. 点击“退出登录”，应回到登录界面；用刚设置的账号可重新进入首页。
5. 无痕脚本验证：未认证访问 `/api/v1/auth/me` 应为 401；登录后带 `Authorization: Bearer <token>` 为 200；登出后旧 token 为 401。
6. 使用 DSH 桌面来源测试 CORS：对 `/setup/status` 的预检应返回 `Access-Control-Allow-Origin: dsh-app://app`；伪造来源 `dsh-app://evil` 不应得到该响应头。
7. 在项目根目录运行 `pnpm test`、`pnpm typecheck`、`pnpm build`。

## 本次实际验收记录

- 自动化：`pnpm test` 4/4 通过；覆盖首次状态、密码哈希与不落库明文、一次性凭据、opaque 会话、退出/过期、重启持久化、坏输入隔离、端口占用拒绝、CORS 桌面来源和伪造来源。
- 静态：`pnpm typecheck` 通过；`pnpm build` 通过（Vite 构建成功，并生成 DSH 客户端包）。
- 真实 DSH 桌面窗口：打开入口 → 首次设置界面 → 查看并填入一次凭据 → 创建临时验收账号 → 进入已登录首页 → 退出 → 重新登录成功。
- 验收后已退出临时账号、关闭宿主、仅删除由本次验收创建的 `~/dsh-reflect-data/` 测试数据，并重新启用 Cadence。当前界面停在干净的首次设置页，没有测试账号，也未读取或保留任何真实用户数据。
- 本节点只确认上述账号和界面能力；P1 的模块机制、备份恢复、reflection 与模块验收仍未验收，留待后续交付。
