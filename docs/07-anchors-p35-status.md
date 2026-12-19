# 07 · 锚点 P3.5 交付记录：界面信息架构 + 反思编辑内锚点管理

状态：**已实现，自动化通过，等待用户验收**。本轮没有开始 P4/P5，没有做重度动效或换肤。

## 1. 先说结论（五句大白话）

1. 反思和锚点现在各用一个紧凑页面，顶部「反思｜锚点」切换，搜索平时收起在页签右边。
2. 反思卡片直接展示正文和锚点摘要，删除收进编辑抽屉底部，并且要再确认一次。
3. 反思和锚点可以互相定位；一条锚点仍然只归属一条反思，但也可以暂时谁都不归属。
4. 反思、维度、锚点新增/换绑/移出会一起保存，保存前不生效，冲突会明确报错，不会偷偷覆盖。
5. 原来的反思、维度、锚点正文、版本历史、状态、状态时间和搜索都保留；旧备份恢复后会自动升级并验证。

## 2. 界面结构与点击路径

### 反思

```text
[反思] [锚点]                                   [搜索（支点，默认收起）]
──────────────────────────────────────────────────────────────────────
维度筛选：全部 工作 成长 …   管理维度           [写一条反思]
──────────────────────────────────────────────────────────────────────
卡片：正文（优先）
      维度标签
      锚点摘要（数量/状态）  添加 · 查看
      弱化日期/编辑标记        [编辑]
```

- 打开「反思」页签得到列表，不再有常驻大输入框。
- 「写一条反思」和卡片的「编辑」都打开右侧抽屉；抽屉内按顺序是正文、已有维度、新维度名、锚点区、底部危险操作。保存后关闭抽屉并刷新列表。
- 卡片只留「编辑」；「添加」会打开同一条反思的编辑器并把焦点带到锚点区；「查看」切到锚点页并带入按该反思来源筛选。
- 编辑抽屉的锚点区包含：
  - **本反思锚点**：每条约显示状态、版本、正文；「移出」只是标记为待移出，再点「撤销移出」可恢复。
  - **选择已有锚点**：本地输入筛选，排除当前反思已绑定的；来自其他反思的标注原文来源，未绑定的单独标注「来自：未关联反思」。
  - **直接新增锚点**：输入正文点「添加」变成待保存条目，可撤销；只写进表单，不立即发请求。
  - 取消/关闭有未保存改动时会先提示；冲突时保留正文/维度输入，丢弃并刷新锚点草稿，提示重新确认。
- 删除在抽屉底部，需二次点击确认；若还有锚点绑定会被服务端拒绝并给出原因。
- 维度管理仍在列表工具栏的次级入口，抽屉支持新建、改名、删除、查看反思计数。
- 搜索点开后是单行输入+结果面板，不常驻长说明文字；结果可定位到反思或打开锚点。

### 锚点

- 卡片按正文优先：正文 → 状态徽标与状态下拉 → 版本号 → 来源摘要或「未关联反思」→ 弱化日期、编辑入口。状态仍可直接在卡片上改。
- 来源筛选是小标签（全部 / 未关联反思 / 各来源反思），不是大块说明区。
- 「编辑」打开右侧抽屉：正文编辑、归属反思选择（含「未关联反思」）、版本历史、删除。保存正文时生成新版本；只改归属不改正文版本、状态和状态时间。
- 锚点的「来源反思」可跳到反思页定位那条反思并打开编辑；反思卡片「查看」跳到锚点页并筛到该来源。

> 没变的部分：正文编辑、状态流转、版本历史没有复制到反思编辑器里；反思编辑器只处理「这条反思绑定了哪些锚点」。

## 3. 数据库迁移 004

新增文件：`modules/reflection/migrations/004_anchor_unbound.sql`。**没有改 001–003，没有改 core.db 结构。**

- `anchors.reflection_id` 改为可空；仍只存一个归属，不做多对多。
- 重建后的 `anchors` 保留原列、原 `status` 约束与 `UNIQUE(id, user_id)`，`reflection_id` 仍是 `REFERENCES reflections(id) ON DELETE RESTRICT`。
- 恢复两个索引：`anchors_user_created(user_id, created_at DESC)`、`anchors_user_reflection(user_id, reflection_id)`。
- 恢复 P3 的三个搜索同步触发器：`anchor_versions_search_insert`、`anchors_search_current`、`anchors_search_delete`。
- **`anchor_versions` 完全不重建、不复制、不删除。** 重建只发生在 `anchors` 表；旧版本历史因此零丢失。
- 迁移文件在事务内执行；外键开关、事务边界与提交前检查由内核迁移器处理（见下一节）。

### 为什么修改了内核迁移器

SQLite 的官方安全建表流程要求：在事务外关闭 `PRAGMA foreign_keys`，在事务内建新表、拷贝、删旧表、改名，提交前确认无外键违规，之后再恢复开关。原先迁移器在 `foreign_keys=ON` 的状态下直接执行迁移，遇到 `DROP TABLE anchors` 会按外键级联删除 `anchor_versions`。

`packages/kernel/src/modules.js` 现在对每个待执行迁移按同一安全顺序运行：

1. `PRAGMA foreign_keys = OFF`；
2. `BEGIN IMMEDIATE`；
3. 执行迁移 SQL；
4. `PRAGMA foreign_key_check`，有违规就抛错；
5. 记录 `module_migrations` 并 `COMMIT`；
6. 失败 `ROLLBACK` 且不写迁移记录；`finally` 中恢复 `PRAGMA foreign_keys = ON`。

新增自动化用例覆盖了「`foreign_key_check` 失败时重建整体回滚、迁移记录不落库」以及重建后外键/触发器/搜索仍然正常。核心库没有新增表或列；这是迁移执行安全性的修补。

## 4. API 契约（在 P3 上只做增量，旧调用继续有效）

前缀：`/api/v1/m/reflection`。反射与锚点仍按登录用户隔离。

### 4.1 反思保存时原子提交锚点变更

`POST /reflections` 与 `PATCH /reflections/:id` 新增可选字段：

```json
{
  "body": "反思正文",
  "dimensionIds": ["..."] ,
  "newDimensionNames": ["..."] ,
  "anchorChanges": {
    "create": [{ "body": "新锚点正文" }],
    "bind": [{ "id": "anchor-id", "fromReflectionId": "old-reflection-id 或 null" }],
    "unbind": ["anchor-id-to-remove"]
  }
}
```

- 三组都可省；同一次保存中同一锚点不能重复出现；总项数上限 100。
- `create`：与反思一起新建锚点 v1 并绑定到当前反思。
- `bind`：把已有（来自其他反思或未绑定）的锚点换绑到当前反思；`fromReflectionId` 必填，可为 `null`。
- `unbind`：把当前反思的锚点移出为未绑定；不删除锚点，不改版本、状态、状态时间。
- 所有正文字段仍按原规则归一化校验；空正文/非法字段报错沿用原错误码（例如 `ANCHOR_BODY_INVALID`、`FIELD_NOT_SUPPORTED`、`ANCHOR_CHANGE_TOO_MANY`）。
- 以上任何一项失败，整次保存回滚：正文、维度、新增锚点、换绑、移出一起撤回。
- 并发冲突：`fromReflectionId` 与当前数据库归属不一致时返回 **409 `ANCHOR_BINDING_CONFLICT`**；锚点不存在（含已删除/不属于当前用户）返回 **404 `ANCHOR_NOT_FOUND`**。不会静默覆盖别人的新归属。

### 4.2 锚点抽屉接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/anchors` | 列表返回所有锚点；未绑定的 `reflectionId: null`、`reflection: null`，仍可搜索。 |
| POST | `/anchors` | 新增 `{ body, reflectionId? }`，`reflectionId` 省略/null/空串表示未绑定；省略或有效字符串表示绑定到该反思。旧 `POST /reflections/:id/anchors` 保留。 |
| PATCH | `/anchors/:id` | 可只带 `body`（生成新版本）；或带 `reflectionId` + `fromReflectionId`（换绑/移出，不产生新版本、不改状态与时间）；也可两者同带，正文生成新版本并更新归属。 |
| PATCH | `/anchors/:id/status` | 与 P3 相同，只更新状态和 `statusChangedAt`，不动正文/版本/归属。 |
| GET | `/anchors/:id` | 返回当前锚点与全部版本（未绑定同样可读）。 |
| DELETE | `/anchors/:id` | 与 P3 相同；删除锚点及其版本。反思仍在时删除仍被拒。 |

抽屉接口错误与旧契约兼容：

- 空 PATCH（既无 `body` 也无 `reflectionId`）：仍是 400 `ANCHOR_BODY_INVALID`。
- 只有 `body` 且未变化：400 `ANCHOR_UNCHANGED`。
- 绑定字段缺一：400 `ANCHOR_CHANGE_INVALID`；`fromReflectionId` 过期：409 `ANCHOR_BINDING_CONFLICT`；不存在：404 `ANCHOR_NOT_FOUND`。
- 反思仍有绑定锚点时删除反思：409 `REFLECTION_HAS_ANCHORS`；锚点全部未绑定或删除后，反思可正常删除。删除未绑定锚点不涉及反思。

响应仍沿用 P3 形状：

```json
{
  "reflection": {
    "id": "...", "body": "...", "createdAt": "...", "updatedAt": "...",
    "dimensions": [{ "id": "...", "name": "..." }],
    "anchorCount": 1,
    "anchorStatusCounts": { "未验证": 1 }
  }
}
```

`anchorCount` / `anchorStatusCounts` 只在有绑定时计数。`/anchors` 视图新增 `reflectionId: string | null` 和 `reflection: object | null`。`/search` 结果结构不变；未绑定锚点也能被搜索到，结果带 `kind: "anchor"` 与 `reflectionId: null`（如页面需要，可按锚点 id 打开）。

## 5. 本轮文件树

```text
modules/reflection/
  manifest.json                         # 版本 1.3.0，迁移清单加入 004
  migrations/
    001_init.sql                        # 未改
    002_anchors.sql                     # 未改
    003_anchor_status_search.sql        # 未改
    004_anchor_unbound.sql              # 新增：可空归属安全重建、索引、搜索触发器
  server/
    index.js                            # 反思保存的 anchorChanges 原子处理；/anchors 抽屉接口扩展
  client/
    ReflectionWorkspace.tsx             # 反思/锚点页签、紧凑反思列表、编辑抽屉内锚点区、维度抽屉
    AnchorWorkspace.tsx                 # 紧凑锚点列表、来源筛选、状态卡片操作、编辑/历史/删除抽屉
    ReflectionSearch.tsx                # 默认收起的单行搜索与结果面板

packages/kernel/src/modules.js          # 迁移执行：事务外关 FK，事务内迁移，提交前 foreign_key_check
packages/web-client/src/styles.ts       # P3.5 布局与抽屉样式（追加在本文件末尾，优先于旧样式）
packages/dsh-plugin/client.js           # 重新构建后的 DSH 客户端包

tests/
  node5.integration.test.js             # P2 旧断言适配新增的锚点摘要字段
  node6.integration.test.js             # 兼容迁移版本/字段断言更新
  node7.integration.test.js             # 新增：P3.5 迁移、原子保存、内核迁移回滚、抽屉接口

docs/07-anchors-p35-status.md           # 本文件
```

未改：`core.db` 表结构、001–003 迁移、其他模块、模块模板；未新增业务模块，未触碰 P4/P5。

## 6. 自动化与冒烟结果

运行环境：Windows，项目自带 Node v24.22.3、pnpm。

```powershell
pnpm --filter @cadence/web-client typecheck
pnpm --filter @cadence/web-client build
node --test --test-concurrency=1 tests/node1.integration.test.js ... tests/node7.integration.test.js
node --check packages/dsh-plugin/client.js
```

最终结果（最近一次）：

- 类型检查：通过（`tsc --noEmit`）。
- 构建：通过，`dist/web/assets/index-Dd1fk6rx.js`（340.96 kB），并重建 `packages/dsh-plugin/client.js`（188,505 bytes）。
- **全量自动化：36 个测试，36 通过，0 失败**（9.6 秒），其中：
  - `tests/node5.integration.test.js`：4/4（P2 锚点/版本/历史/权限）+ 旧备份恢复；
  - `tests/node6.integration.test.js`：5/5（P3 状态、搜索、备份兼容）；
  - `tests/node7.integration.test.js`：4/4（P3.5）；
  - 其余 node1–node4 为核心认证、模块生命周期、备份恢复、P1 反思，全部通过。
- 最小启动冒烟：独立临时数据目录启动 Cadence 宿主 → `/health` 200、根页面 200、启用内置 reflection 模块（版本 1.3.0）成功、`/api/v1/m/reflection/anchors` 200；进程正常关闭并清理临时目录。
- 没有用鼠标/GUI 自动化逐条点击界面；界面交互留给你实际使用验收。

### node7 覆盖的关键场景

1. **P3 备份自动升级 004**：先由 P3 代码生成真实备份（含锚点、多个版本、状态/时间、搜索），再恢复并让新模块自动应用 004。校验：锚点数量与全部版本逐项一致、状态与状态时间不变、搜索命中一致、反思/维度原文不变、`foreign_key_check` 干净；新增未绑定锚点可搜索、可重新绑定；仍有绑定时反思删除被拒，全部移出后可删。
2. **反思保存原子性**：一次 PATCH 同时改正文、维度并新增/换绑/移出一个锚点，全部成功；一个冲突的换绑使整次回滚，正文/维度/锚点/版本计数均不变，返回 409 `ANCHOR_BINDING_CONFLICT`。
3. **内核迁移安全**：故意让迁移的 `foreign_key_check` 失败（用测试注入的坏迁移），验证已重建的表回滚到旧结构、无迁移记录，之后修复可正常重跑。
4. **锚点抽屉 API**：直接创建未绑定锚点；PATCH 只改归属不生成版本且保留状态与时间；换绑冲突 409；编辑正文生成新版本；旧接口继续可用。

## 7. 验收自测清单（手动，约 5 分钟）

1. 更新后刷新 DSH 里的 Cadence 页面；若仍是旧界面，先重新加载插件/重启 DSH 再打开。
2. 反思页：默认看到列表和顶部「反思｜锚点」；搜索默认收起，点开后只有单行输入，无长说明。
3. 写一条反思，直接新增一个锚点并保存；确认回到列表，卡片有正文、弱化日期、锚点摘要和「添加/查看」。
4. 再编辑同一条反思：移出该锚点先不保存再撤销，然后保存为已移出。去锚点页确认它显示「未关联反思」，仍出现于来源筛选「未关联反思」、可搜索、可改状态、可打开编辑。
5. 在锚点页编辑该锚点，从抽屉里重新绑定到一条反思并保存；确认版本/状态/状态时间没有被重置，反思原文仍在。
6. 搜索一个只在锚点里的词或只在反思里的词，点击结果分别应打开锚点抽屉或在反思列表定位并打开编辑。
7. 删除带锚点的反思 → 应被拒绝；把锚点全部移出并保存后 → 反思可删，锚点仍保留为未关联。
8. 刷新/重启后旧数据仍在；这是本地真实数据，不需要清空。

## 8. 已知边界与后续

- 本轮仍为单账号本地使用；未做多用户 UI。
- 当时未实现 P4 周期汇总/统计与 P5 归档；这两项已在 `docs/08-overview-p4-status.md`、`docs/09-review-archive-p5-status.md` 中交付并通过验收（本文保留 P3.5 交付时的状态）。
- 锚点归属变更的实际可见结果以保存后刷新列表为准；编辑抽屉不提供独立的「状态历史」列表（只有状态时间字段），也不是本轮的新需求。
- 若浏览器仍缓存旧 `client.js`，以刷新/重启 DSH 后再验收为准。
