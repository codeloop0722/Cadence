# Cadence — 项目开发约定

本文件是给所有开发代理的约束。动手前先读完；与口头讨论冲突时，以本文件为准。

---

## 1. 产品定位

- 以“反思”为入口的个人生活管理系统，不是替用户做规划的 AI。
- AI 是放大器，不是大脑。系统只负责组织、存储、展示、检索。
- 转化由用户完成：锚点由用户自己写，执行由用户自己来，结果由用户自己验收。
- 系统不替用户判断优先级、不自动生成锚点、不替用户验收、不主动催促。
- 提醒不默认开启；将来若有，必须由用户显式开启。
- 数据独立、可迁移。数据不绑定 DSH 会话日志、插件运行时目录。

## 2. 已拍板的决定

| 项 | 决定 |
|---|---|
| 数据目录 | 默认 `~/dsh-reflect-data/`，可配置 |
| 备份 | 默认每日一次，频率与保留份数可自行调整；默认保留最近 14 份 |
| 账号 | 当前单账号；表结构与业务表从第一天保留 `user_id` |
| 视觉 | 简约、干净、有留白、暖感；主色有冲击力；具体配色由美学原型提案给用户挑选 |
| 美学验证时机 | P0 不最早做，可放到 P4 或 P5；阶段顺序见第 6 节 |
| 手机 APP 技术栈 | 未定，后续阶段再选 |
| 服务器部署方案 | 未定，后续阶段再选 |

## 3. 架构：小内核 + 可插拔业务模块

### 内核（固定，不插件化）

内核提供且只提供这些能力：

- 认证（账号密码 + opaque session token）
- 模块管理
- 数据库与迁移调度
- 备份恢复
- API 网关
- UI shell
- slot registry
- 模块间服务注册（`ctx.services`）

业务功能**必须**是独立模块。最多同时启用 4 个；当前只实现 `reflection` 模块，其余 3 个只保留接入能力，**不设计、不实现具体功能**。

DSH 插件只是第一阶段的客户端壳与本地宿主：

- Host 半包：Node 端，内嵌 Fastify 本地 API，监听 `127.0.0.1`。
- Client 半包：React + TypeScript，向 DSH Web UI 注册界面。
- 模块机制不得依赖 DSH 插件运行时；内核与模块原样可迁到独立 Fastify 服务，不重写。

### 技术选型

- 后端：Node + Fastify（不用 Express）
- 数据库：SQLite（第一阶段不用 PostgreSQL）
- 驱动：`node:sqlite` 或 `better-sqlite3`，按实际 Node 版本定
- 接口：REST/JSON，路径带 `/api/v1`

### 模块之间的规则

- 每个模块独立目录。
- 模块间不直接 import、不直接 JOIN、不互相读库。
- 通信只能走 `ctx.services` 的 `provide` / `get`，manifest 用 `provides` / `consumes` 声明。
- 模块 UI 只调 API，不直接访问数据库。
- 模块不得自行连库、不得自行鉴权、不得读写 `core.db` 或其他模块库。

### 数据层

- 内核库 `core.db`：`users`、`sessions`、`modules`、`module_migrations`、`schema_version`。
- 每个业务模块独立库：`modules/<id>.db`，例如 `modules/reflection.db`。
- 业务表必须含 `user_id`。
- 备份：用 SQLite backup API 逐库备份，每库做 `PRAGMA integrity_check` 返回 `ok` 后才可信，再打包并附 manifest。不直接复制 `.db`。
- 恢复：先校验到临时目录（manifest、校验和、完整性），通过才动现有数据；替换前先自动备份当前库；再原子替换。
- 缺失模块的数据保留为 orphan，不加载、不删除。

## 4. 模块开发标准 v1（第一阶段强制）

### 目录结构

```
modules/<id>/
  manifest.json
  server/index.js
  client/index.js
  migrations/
    001_<name>.sql
    002_<name>.sql
```

### manifest 必填字段

`id`、`name`、`version`、`core`、`apiPrefix`、`dataFile`、`migrations`、`server`、`client`、`uiSlots`、`permissions`；另用 `provides` / `consumes` 声明模块间服务依赖。

- `apiPrefix` 必须为 `/api/v1/m/<id>`。
- `dataFile` 必须位于 `modules/` 下，即 `modules/<id>.db`。
- 迁移文件按 `001_`、`002_` 顺序命名。
- 内核用 `core` 声明的版本做兼容判断；不兼容则标记 `incompatible`，不启用、不删数据。

内核加载时校验：必填字段齐全、`id` 唯一、`core` 兼容、入口存在、`dataFile` 合法；任一项失败则**拒绝启用并明确报错**。

### server 入口

- 导出 `register(ctx)`。
- `ctx` 提供 `db`、`router`、`services`、`config`、`logger`。
- `db` 只是本模块自己库的句柄，由内核按 `dataFile` 打开。
- 路由只能挂在自身的 `apiPrefix` 下。

### client 入口

- 导出 `register(ctx)`。
- 只能注册 manifest 中声明的 slot。
- `slot` 白名单（第一阶段）：`nav.primary`、`page.<moduleId>`、`settings.section.<moduleId>`、`dashboard.widget`。
- 注册白名单之外的 slot 直接报错。

### 模块生命周期

```
discover → install → enable → disable → uninstall（默认保留数据）→ purge（先备份 + 二次确认）
```

最小模块管理器必须实现：

- 扫描 `modules/*/manifest.json`，校验后写入 `modules` 表；失败写明原因。
- 启用：开库、跑迁移（版本记入 `module_migrations`）、挂路由、注册 slot。
- 禁用：移除路由和 slot，保留数据与迁移记录。
- 启动只加载 `enabled` 的模块。
- 最多同时启用 4 个，超过则拒绝。
- `uninstall` 保留数据；`purge` 必须先对该模块库备份并二次确认，才删除库与迁移记录。
- 资源释放、禁用流程与 `modules` 表状态遵循第 9 节架构补充 v1.1。

第一阶段只做本地目录发现，不做远程安装、热插拔、插件市场。

### 验收（硬性）

- 模块放进 `modules/` 能被发现。
- 启用后路由可达、slot 出现。
- 禁用后路由 404、slot 消失、数据保留。
- 卸载保留数据；purge 需二次确认并先备份。
- 全程不碰 `core.db` 与其他模块库。
- 契约不合法时拒绝启用并报错；超过 4 个被拒；坏模块不影响其他模块。
- 随交付附带 `module-template` 脚手架。

### reflection 模块

- 第一个业务模块，不是写死在系统里的唯一功能。
- `id: "reflection"`、`apiPrefix: "/api/v1/m/reflection"`、`dataFile: "modules/reflection.db"`。
- 迁移从 `001_init.sql` 开始，业务表均含 `user_id`。
- P1 只做反思录入、列表、编辑、删除、维度筛选；锚点相关表可以建表留位，但不暴露锚点接口。

## 5. 安全与数据规则

- 系统必须登录才能访问。
- 健康检查固定 `/health`，不在 `/api/v1` 下，不需鉴权；`/api/v1/auth/login` 不需鉴权；其余 `/api/v1/*` 必须鉴权。
- 导出、导入、恢复备份同样必须登录后调用。唯一例外：本机尚无任何账号时，允许用本机一次性设置凭据调用受允许来源与显式确认保护的 `POST /local/restore` 完成首次迁移；首个账号存在后该入口永久关闭，正常的 `/api/v1/backups` 与 `/api/v1/restore` 仍必须 Bearer 登录。
- 密码用 Argon2 或 bcrypt 哈希；登录接口限流。
- 服务端只存 token 的 hash；登出即撤销。
- 备份文件含全量数据，落盘权限 `600`；恢复前先备份当前库。
- 上传大小有限制；备份不放进 DSH 插件目录。

## 6. 当前阶段

P1–P5 均已实现并通过验收；P6 界面与样式打磨已交付。当前不再扩展功能，进入第一阶段收尾。

### 当前：第一阶段收尾（P1–P5 已完成）

- 内核：认证、UI shell、slot registry、API 网关、数据库与迁移调度、备份恢复已完成。
- 最小模块管理器：按第 4 节标准实现扫描、校验、启/禁/卸载/purge，已完成。
- reflection 模块已挂载：P1 反思录入/编辑/删除/维度筛选；P2 锚点与版本；P3 状态流转/搜索；P3.5 无绑定锚点与原子保存；P4 概览与周期小结；P5 回顾与归档；P6 界面与样式打磨。
- 已交付 `module-template`。
- P1 验收已通过；P2–P5 的交付与验收记录见 `docs/05`–`docs/09`（P4 见 `docs/08-overview-p4-status.md`，P5 见 `docs/09-review-archive-p5-status.md`）。
- 第一阶段收尾待办：
  - 自包含插件打包（当前 DSH 插件以 `link:` 本地目录安装，`modules/reflection` 尚未随包分发）。
  - 干净机器/全新 DSH profile 的安装与升级验证。
  - 文档总览/索引与旧文档状态一致性检查。
  - 最终全量回归与发布安排（是否 push、是否发布插件市场另行确认）。

### 阶段进度

- P1 基础闭环：完成（`docs/01`–`docs/04`）。
- P2 锚点与版本：完成（`docs/05`）。
- P3 状态、关联原文与搜索：完成（`docs/06`）。
- P3.5 锚点管理与原子保存：完成（`docs/07`）。
- P4 周期小结与概览统计：完成并验收（`docs/08`）。
- P5 回顾与归档：完成并验收（`docs/09`）。
- P6 界面与样式打磨：完成并交付。
- 原 P0 静态原型：已由 P6 界面打磨覆盖，不再作为待做项。

## 7. 不做清单（第一阶段）

- 不实现其他 3 个核心功能，不为它们建表、设计功能。
- 不做锚点接口与版本历史（P1）。
- 不做全文搜索、统计图表、周期汇总、评估（P1）。
- 不做远程安装、热插拔、插件市场。
- 不做多用户；只留 `user_id` 与表结构。
- 第一阶段不默认开启任何催促提醒。
- 不直接复制 `.db` 做备份。
- 不用 Express，不用 PostgreSQL。
- 不把数据写入 DSH 会话日志或插件运行时目录。
- 不一次实现 P2–P5。

## 8. 工作方式

- 遇到未决项先问，不自行决定。
- 每阶段交付：文件树、API 契约、SQL schema、验收步骤。
- 小步推进，不一次性生成整个系统。
- 每个阶段结束后，先让用户确认，再开始下一阶段。

## 9. 架构补充 v1.1（P1 动代码前生效）

### 模块资源释放

- `register(ctx)` 可返回 `dispose()`；`ctx` 同时提供 `onDispose(fn)` 收集清理函数。
- 模块必须清理自己创建的定时器、事件监听、文件句柄、子进程。
- 禁用流程：停止接收新请求 → 等待进行中请求完成 → 逆序调用清理 → 移除路由和 slot → 保留数据。
- 验收：禁用后无残留定时器/监听器/句柄；路由 404、slot 消失。

### 模块间服务生命周期

- `ctx.services` 注册表由内核持有；`provide` 绑定提供方模块的启用状态。
- `get` 在提供方未启用时抛 `SERVICE_UNAVAILABLE`；调用方不得缓存跨模块服务实例，每次通过 `get` 获取。
- 禁用提供方前先 draining，再调用其 `dispose`。

### dataFile 与附属文件

- `dataFile` 必须精确等于 `modules/<id>.db`；拒绝 `..`、绝对路径、子目录、与其他模块重叠。
- `-wal`、`-shm` 附属文件归该模块；恢复替换和 purge 时一并处理。
- 启用前核对 manifest 的 `id`、`apiPrefix`、`dataFile` 与 `modules` 表记录一致；不一致标记 `invalid`，拒绝启用。

### 模块状态与 install

- `modules` 表增加 `state`：`discovered` / `invalid` / `enabled` / `disabled`；`invalid` 带 `error`。
- 本地模式下 `discover` 即登记完成；`invalid` 保留可查，不能启用。
- `enable` 只允许 `discovered/disabled` 且校验通过；最多同时启用 4 个，按 `enabled` 计数，禁用后释放名额。

### 恢复维护流程

- 恢复是维护操作：获取维护锁 → 暂停新写入并等待进行中请求 → 关闭所有数据库句柄 → 解压到数据目录同文件系统的临时目录 → 校验 manifest/checksum/integrity_check → 先备份当前数据 → 原子替换并清理旧 `-wal/-shm` → 重新打开数据库、重载 enabled 模块 → 释放维护锁。
- 任一步失败：从预备份回滚，重新打开，返回错误。
- Windows 必须先关句柄再替换；Linux 依赖同文件系统 rename 原子性，临时目录放同文件系统。
- 恢复 `core.db` 会覆盖 `sessions`，恢复后要求重新登录。
- 缺失模块数据移入 `orphan/`，不加载、不删除。
- 验收：坏包不覆盖现有数据；替换中途失败可回滚；恢复后数据一致且需重新登录。

### 路径与计数

- 健康检查固定 `/health`，不在 `/api/v1` 下，不需鉴权；`/api/v1/auth/login` 不需鉴权；其余 `/api/v1/*` 必须鉴权。
- 启用名额按 `state='enabled'` 计数，禁用后释放。

## 10. 实现时必须落实

模块禁用时必须有资源释放机制（`register` 返回 `dispose` 或 `onDispose`），模块间服务在提供方未启用时要明确报错，`dataFile` 必须精确为 `modules/<id>.db` 并处理 `-wal`/`-shm`，恢复备份要先关句柄再替换。这些细节在实现时直接落实，并在实现计划中说明。
## 长期开发策略

### 架构红线（不可破）
1. 小内核 + 可插拔业务模块；最多同时 4 个业务模块。当前只实现 reflection，另外 3 个不提前设计、不建表。
2. 模块独立目录、manifest、独立 SQLite 库、独立路由、独立 UI slot；模块间不直接 import/JOIN，走内核服务或 API。
3. DSH 插件只是第一阶段宿主壳；系统必须能独立运行并原样迁到独立 Fastify 服务。
4. 数据独立可迁移；备份恢复用 SQLite backup API + 完整性校验；真实数据操作前先备份；测试用临时目录。
5. 系统必须登录；表结构保留 user_id；手机端未来做独立 APP，不做远程连回 DSH 的绕路。
6. AI 是放大器不是大脑：系统不自动写锚点、不自动评分、不自动总结、不替用户判断优先级、不默认催促。
7. 界面美观与仪式感是产品目标，但分小步打磨，不做全站重写和重度动效工程。
8. 新模块必须遵守模块开发标准，通过校验后即可插拔；不合适的模块可禁用/卸载，保留数据。

### 开发刹车（防过度开发）
1. 只按真实使用中的明确问题推进；不自动进入下一阶段，不为未来臆想需求加抽象、加表、加接口。
2. 一次只改一件事；改动前 3–5 行说明；交付只给 5 句大白话 + 改动文件 + 简要测试结果。
3. 测试只覆盖核心不变量；旧测试不写死迁移版本和响应字段全集；只跑相关定向测试 + 必要构建一次；不做全量回归、GUI 自动化、真实桌面逐条验收、截图和长文档。
4. 迁移只追加不改旧；能加可空字段就不重建表；重建被外键引用表必须保护子表历史。
5. 改模块必须同步真实数据目录并重载；真实数据备份保留；临时冒烟不混真实数据。
6. 用户说停就停，不自行扩大范围或重构。
7. 所有界面改动必须遵守 `docs/UI_LAYOUT_SPEC.md`；它优先于旧的通用西文规范，涉及 UI 时先读再改。
