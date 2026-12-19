# 09 · P5 交付记录：回顾与归档

状态：已实现，自动化与独立验收通过（2026-12-19）。reflection 模块版本 `1.4.0`，迁移列表包含 `001`–`005`；未引入依赖。

## 1. 先说结论（五句大白话）

1. 反思和锚点都可以「归档」；归档只是暂时放下，原文、版本、状态和时间都不会被删除或改写。
2. 归档后默认列表、概览当前数、维度计数和搜索都不再显示它；归档总数单独统计。
3. 归档内容可以在「筛选 → 已归档」里查看并恢复；锚点归档后详情和版本历史仍可读取。
4. 「···」菜单里的「回顾」是只读抽屉，可以按反思/锚点、时间范围和锚点状态慢慢看原文。
5. 反思只要还有锚点（包括已归档锚点）就不能直接删除；旧备份恢复后会自动应用 005，归档状态随备份/恢复保留。

## 2. 范围与文件树

```text
modules/reflection/manifest.json                    # version 1.4.0，migrations 增加 005_archive.sql
modules/reflection/migrations/005_archive.sql       # reflections/anchors 增加 archived_at TEXT
modules/reflection/server/index.js                  # 归档/恢复接口、archived 过滤、搜索与概览过滤
modules/reflection/client/ReflectionReview.tsx      # 只读「回顾」抽屉
modules/reflection/client/reflection-status.ts      # 回顾时间范围与状态样式映射
modules/reflection/client/ReflectionWorkspace.tsx   # 反思卡片的归档/恢复/撤销与已归档视图
modules/reflection/client/AnchorWorkspace.tsx       # 锚点卡片的归档/恢复与已归档视图
modules/reflection/client/ReflectionOverview.tsx    # 概览按活跃/已归档口径显示
packages/web-client/src/styles.ts                   # 回顾抽屉、已归档提示等样式
tests/node10.integration.test.js                    # P5 三个集成测试
packages/dsh-plugin/client.js                       # 构建后的 DSH 客户端包（含 P5 界面）
docs/09-review-archive-p5-status.md                 # 本文件
```

## 3. SQL schema 与迁移

`modules/reflection/migrations/005_archive.sql` 全文：

```sql
-- P5: archive is a reversible visibility flag, not deletion.
-- Existing rows and restored older backups have no archived_at, so they are active.
ALTER TABLE reflections ADD COLUMN archived_at TEXT;
ALTER TABLE anchors ADD COLUMN archived_at TEXT;
```

- 两列均为可空 ISO 时间字符串：`NULL` 表示进行中，非空表示已归档。
- 旧数据库或旧备份升级时，已有行自动为 `NULL`（活跃），不需要回填。
- 本迁移不修改 `reflection_search` FTS5 表与搜索触发器；归档过滤在查询结果校验时按 `archived_at` 完成（见第 4 节）。
- 归档/恢复不写入 `anchor_versions`，不会产生新版本；版本追加只读约束保持不变。

## 4. 行为与数据规则

### 4.1 反思归档

- `PATCH /api/v1/m/reflection/reflections/:id/archive`，请求体 `{ "archived": true | false }`。
- 归档只写 `reflections.archived_at`；正文、`created_at`、`updated_at` 不变；重复归档或重复恢复幂等（返回原有归档时间/`null`）。
- 默认 `GET /reflections` 不再返回已归档反思；`GET /reflections?archived=true`（或 `archived=1`）只返回已归档反思。
- 该反思在维度 `reflectionCount`、概览的当前反思数/周期新增、反思全文搜索中均被排除。
- 该反思已经绑定的锚点**不会**自动归档：它们在锚点默认列表中仍为活跃行，并带 `sourceArchived: true` 和来源反思的 `archivedAt`；锚点正文仍可按活跃锚点被搜索到。
- 反思的锚点摘要（`anchorCount` / `anchorStatusCounts`）只统计活跃锚点。

### 4.2 锚点归档

- `PATCH /api/v1/m/reflection/anchors/:id/archive`，请求体 `{ "archived": true | false }`。
- 归档只写 `anchors.archived_at`；正文、版本号、`updated_at`、`status`、`status_changed_at` 不变；重复归档/恢复幂等。
- 默认 `GET /anchors` 不再返回已归档锚点；`GET /anchors?archived=true`（或 `1`）只返回已归档锚点。
- 已归档锚点从锚点搜索、反思锚点摘要和概览当前状态分布中排除；`GET /anchors/:id` 仍可读取其详情与全部历史版本。
- 恢复即把 `archived_at` 置回 `NULL`，内容与状态时间不变，记录重新出现在列表、摘要、状态分布和搜索中。

### 4.3 查询参数与错误

- `archived` 省略或 `false` / `0` → 仅活跃；`true` / `1` → 仅已归档；其他值返回 `400 FILTER_INVALID`，消息为“归档筛选只能选择进行中或已归档。”。
- 归档/恢复接口 `archived` 必须是 JSON 布尔值；缺失或非布尔返回 `400 ARCHIVE_STATE_INVALID`，消息为“归档状态必须是‘归档’或‘恢复’。”。
- 非本人或不存在资源仍按既有归属规则返回 `404`。

### 4.4 搜索与删除保护

- 搜索仍走 `/api/v1/m/reflection/search?q=...`。FTS5 索引行不会因归档删除；结果收集时用 `user_id`、`archived_at` 校验并核对当前正文，已归档反思/锚点不会出现在结果中。
- 活跃锚点即使来源反思已归档也仍可被搜索命中，并返回 `sourceArchived: true`。
- 反思只要还有绑定锚点（无论锚点是否已归档）就不能删除，返回 `409 REFLECTION_HAS_ANCHORS`；必须先把锚点移出/解绑后再删。
- 归档不是删除；不提供“清空已归档”操作。

## 5. 界面与点击路径

### 回顾

1. 进入反思工作区，点右上角「··· / 更多操作」。
2. 点击「回顾」，从右侧打开只读抽屉；可用右上角 × 或「关闭回顾」关闭。
3. 「看什么」切换反思/锚点；「写下时间」切换全部/最近7天/最近30天；选锚点时出现「当前状态」筛选（全部 + 四种状态）。
4. 列表按写下/创建时间从早到晚显示原文；锚点额外显示当前状态、最近状态修改时间，以及“来源反思已归档”提示。
5. 回顾不提供编辑/删除按钮，也不加载已归档内容；已归档内容仍在筛选面板的「已归档」视图查看。

### 归档与恢复

1. 反思卡片右上角「···」→「归档」；锚点卡片对应「归档锚点」。归档后出现提示“已归档，可在‘已归档’里恢复。”，并提供短暂「撤销」。
2. 打开顶部「筛选」面板，切换「当前 / 已归档」；已归档反思/锚点卡片提供「恢复到日常列表」按钮，恢复后提示“已恢复到日常列表。”并回到活跃列表。
3. 锚点的已归档视图显示说明：“已归档的锚点仍保留原文与历史，可随时恢复。”
4. 反思编辑抽屉底部的删除仍需二次确认；有绑定锚点时服务端会拒绝并显示原因。

## 6. 验收记录（2026-12-19）

- 定向自动化：`tests/node10.integration.test.js` 3/3 通过；与 `tests/node8.integration.test.js` 一起 5/5 通过。
- 全量自动化：**43 个测试，43 通过，0 失败**（约 11.8 秒），覆盖 P1–P5、旧备份升级、迁移回滚、备份恢复与首次恢复。
- `node10` 关键场景：
  1. 归档可见性可逆、活跃计数/搜索更新、正文与状态时间不变、重复操作幂等、删除保护、恢复后重新出现。
  2. 不含 005 的旧 P4 备份可恢复并自动升级 005，旧内容仍活跃且可搜索；归档/恢复可用。
  3. 含归档状态、版本、状态和筛选搜索的 P5 备份恢复到全新数据目录后保持一致。
- 独立临时实例验收：在新数据目录建账号并启用 reflection，创建 3 条反思、5 个锚点，逐一验证概览口径、归档/恢复幂等、活跃/已归档列表、搜索过滤、来源归档标记、版本历史读取、删除保护、005 迁移与临时数据清理；共 44 项断言全部通过。
- 真实浏览器界面验收（隔离临时实例 + 合成数据，1680×998 视口）：
  - 从「···」菜单打开「回顾」，显示两条活跃反思（旧的在前）；切到锚点后出现状态筛选，选择「已确认」只显示匹配的 1 条锚点及其状态修改时间。
  - 在「筛选 → 已归档」看到归档反思和“恢复到日常列表”按钮；点击后出现“已恢复到日常列表。”提示，切回「当前」后该反思重新出现在列表。
  - 真实用户数据未被触碰；临时服务已停止，临时 Chrome 窗口与临时目录已清理。

## 7. 手动验收步骤（约 5 分钟）

1. 登录 → 反思 → 右上角「···」→「回顾」；切反思/锚点、时间范围、锚点状态，确认只出现活跃记录且原文只读。关闭回顾。
2. 在一条反思卡片菜单点「归档」；确认出现归档提示并可短暂「撤销」。
3. 点「筛选」→「已归档」，找到该反思；点「恢复到日常列表」，确认提示“已恢复到日常列表。”，切回「当前」后反思重新出现。
4. 在锚点页归档一个锚点，切到筛选「已归档」查看它的状态/原文；打开详情确认版本历史仍在，再恢复。
5. 搜索一个只在已归档记录里的词应无结果；恢复后应重新命中。若搜索活跃锚点且来源反思已归档，确认结果仍出现且标注来源已归档。
6. 对仍有锚点的反思执行删除，应被拒绝；把所有锚点移出后再删才允许。
7. 回到「概览」确认当前数与已归档数随归档/恢复同步变化。
8. 旧的 P4 备份恢复与 P5 备份跨目录恢复已由 `tests/node10.integration.test.js` 自动覆盖。

## 8. 已知边界与后续

- 归档是可见性标记，不是删除；FTS 行可能仍在索引中，但查询时会过滤并验证，不会泄漏已归档内容。
- 反思归档不自动归档其锚点：锚点作为独立记录继续活跃，界面以 `sourceArchived` / “来源反思已归档” 标注。若未来希望“归档反思时一并收起锚点”，需要另行决定。
- 回顾只展示当前活跃记录，不提供历史状态事件时间线，也不在回顾抽屉内做搜索；搜索在筛选面板中。
- 周期小结边界同 `docs/08-overview-p4-status.md`：只做数字统计，不做评分或自动评价。
- 仍为单账号本机使用；多用户 UI、云同步与多端冲突处理不在第一阶段范围。
