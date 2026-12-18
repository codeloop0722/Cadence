# Cadence for DeepSeek Harness

Cadence 是一个以“反思”为入口的个人生活记录空间。本包负责它在 DSH 里的接入与本地运行：

- Host 半包内嵌 Cadence 自己的 Fastify 内核，只监听 `127.0.0.1:4318`。
- Client 半包在 DSH 侧栏添加 **Cadence** 入口，在 `shell.overlay` 注册全窗口界面。
- 首次运行会把内置 `reflection` 模块同步到 `<dataDir>/modules/reflection`，并在模块尚未被用户禁用时自动启用。
- 账号、SQLite 数据库与设置凭据都属于 Cadence，不属于 DSH；默认保存在 `~/dsh-reflect-data/`。

## 使用

1. 在 Plugins 中启用 **Cadence**（通常安装后即启用）。
2. 点击侧栏底部的 **Cadence**，打开界面。
3. 首次使用时点击 **查看本机设置凭据**，用该凭据创建本机账号。凭据成功后立即作废。
4. 以后用用户名和密码登录。点击 **退出登录** 会撤销服务端会话。

首次设置接口只在 Cadence 自己的可信界面来源中可用；API 使用 opaque session token，客户端把当前 token 保存在自己的浏览器 localStorage，数据库只保存 token 的 SHA-256。密码以 bcrypt 哈希保存。第一位用户通过本机数据目录中的一次性凭据创建，避免未登录远程请求抢占首个账号。

## 当前范围

当前仓库的业务代码已实现到 P5：内核具备认证、模块管理、备份恢复和维护通道；`reflection` 模块包含反思、维度、锚点与只追加的版本历史、锚点状态、全文搜索与来源定位，并已提供 P4 总览/评估与 P5 归档。节点 ①–③ 的契约见 [节点 ② 交付说明](../../docs/02-module-system-status.md)、[节点 ③ 交付说明](../../docs/03-backup-restore-status.md)；模块侧见 [P1 交付说明](../../docs/04-reflection-status.md)、[P2 交付说明](../../docs/05-anchors-p2-status.md)、[P3 交付说明](../../docs/06-anchors-p3-status.md)、[P3.5 交付说明](../../docs/07-anchors-p35-status.md)。P4/P5 的独立说明文档仍待补齐。停用插件只会关闭本机宿主与界面入口，不会删除 Cadence 数据。

## 配置

插件行的 `config` 支持：

| 键 | 默认值 | 说明 |
|---|---|---|
| `port` | `4318` | Cadence 本机服务端口；客户端默认连接 `http://127.0.0.1:4318` |
| `dataDir` | `~/dsh-reflect-data` | Cadence 数据目录，独立于 DSH 会话与插件目录 |
| `allowedOrigins` | `[]` | 额外允许访问本机 API 的来源（DSH 桌面与 DSH Web 的来源会自动加入） |

如果修改端口，还需在构建 DSH 客户端时提供同一 `http://127.0.0.1:<port>` 地址（默认构建值即 4318）。数据目录和 DSH 的会话日志互不依赖。

本地开发可通过 DSH 的本地目录安装（pnpm `link:`）直接接入本仓库；如需对外分发插件包，还需把 kernel 依赖与内置模块纳入发布包清单。
