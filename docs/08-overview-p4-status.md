# 08 · P4 交付记录：周期小结与概览统计

状态：已实现，自动化与独立验收通过（2026-12-19）。本阶段未新增数据库迁移、未改动 manifest、未引入依赖。

## 1. 先说结论（五句大白话）

1. 反思工作区顶部有「概览」页签，能看到当前的反思数、锚点数、未关联锚点数和锚点状态分布。
2. 可以切换「全部 / 最近7天 / 最近30天」；当前数量和周期新增按写下时间计算。
3. 「最近有状态修改的锚点」按最后一次手动改状态的时间计算；系统不保存完整的状态事件历史。
4. 已归档的反思和锚点不计入当前数量与周期新增；归档总数单独显示，且不受时间范围影响。
5. 现在的“周期评估”是结构化数字小结，不包含评分、趋势图或自动生成的评价文字。

## 2. 范围与文件树

```text
modules/reflection/server/index.js        # overview 聚合查询、时间范围校验、GET /overview
modules/reflection/client/ReflectionOverview.tsx  # 概览卡片、状态分布、周期小结
modules/reflection/client/ReflectionWorkspace.tsx # 顶部「反思｜锚点｜概览」页签入口
packages/web-client/src/styles.ts         # .cadence-overview* 样式
tests/node8.integration.test.js           # P4 两个集成测试
docs/08-overview-p4-status.md             # 本文件
```

- 依赖既有迁移：`003_anchor_status_search.sql`（status、status_changed_at）、`004_anchor_unbound.sql`（可空 reflection_id）、`005_archive.sql`（archived_at）。
- 未新增表、列、索引、触发器或依赖；P4 只读现有反思、维度和锚点数据。

## 3. API 契约

```http
GET /api/v1/m/reflection/overview?range=all|7d|30d
Authorization: Bearer <token>
```

- `range` 省略时按 `all` 处理；非法值返回 `400 OVERVIEW_RANGE_INVALID`，消息为“时间范围只能选择全部、最近7天或最近30天。”
- 未登录访问返回 `401`（沿用全局默认拒绝）。
- 成功响应：

```json
{
  "range": "all",
  "since": null,
  "current": {
    "reflections": 2,
    "anchors": 4,
    "unboundAnchors": 2,
    "statuses": { "未验证": 1, "验证中": 1, "已确认": 1, "已放弃": 1 }
  },
  "period": {
    "newReflections": 2,
    "newAnchors": 4,
    "statusChangedAnchors": 3
  },
  "archived": { "reflections": 1, "anchors": 1 }
}
```

- `since`：`all` 为 `null`；`7d` / `30d` 为当前时间往前 7 / 30 天的 ISO 时间。
- `statuses` 始终包含四种锚点状态，没有记录的键值为 `0`。

## 4. 统计口径与 SQL 依赖

统计代码位于 `modules/reflection/server/index.js` 的 `overview()`（当前约 984–1017 行），使用五类聚合查询：

| 指标 | 口径 |
| --- | --- |
| `current.reflections` | `reflections` 中 `archived_at IS NULL` 且 `created_at >= since` |
| `current.anchors` | `anchors` 中 `archived_at IS NULL` 且 `created_at >= since` |
| `current.unboundAnchors` | 上述活跃锚点中 `reflection_id IS NULL` |
| `current.statuses[*]` | 上述活跃锚点按 `status` 分组计数 |
| `period.newReflections` / `newAnchors` | 与 current 使用同一时间窗口和活跃条件（即窗口内写下/创建的活跃记录） |
| `period.statusChangedAnchors` | 活跃锚点中 `status_changed_at IS NOT NULL AND status_changed_at >= since`；只看最后一次手动修改时间，不要求创建时间在窗口内 |
| `archived.reflections` / `anchors` | 该用户 `archived_at IS NOT NULL` 的行数；**不受 range 影响** |

说明：因为系统只保留 `status_changed_at` 这个“最后一次手动修改时间”，没有状态事件日志，所以周期小结只能回答“最近有多少条锚点被改过状态”，不能还原每次状态变化的历史总量。

## 5. 界面与点击路径

1. 从侧栏「反思」进入反思工作区。
2. 点击顶部「概览」页签（同级为「反思」「锚点」）。
3. 顶部可选择「全部 / 最近7天 / 最近30天」；标题会显示「周期小结 · 全部时间 / 最近7天 / 最近30天」。
4. 页面展示三块：
   - **记录与关联**：反思总数、锚点总数、未关联反思的锚点数，以及已归档的反思/锚点数量。
   - **锚点当前状态**：未验证、验证中、已确认、已放弃及各自数量。
   - **周期小结**：新增反思、新增锚点、最近有状态修改的锚点。
5. 在「反思」或「锚点」页签里归档、恢复、新增或改状态后，切回「概览」即可看到重新计算的结果。

## 6. 验收记录（2026-12-19）

- 定向自动化：`tests/node8.integration.test.js` 2/2 通过；与 P5 测试一起运行 5/5 通过。
- 全量自动化：`node --test --test-concurrency=1` 共 **43 个测试，43 通过，0 失败**。
- 独立临时实例验收：新数据目录启动 → 建账号 → 启用 reflection → 创建 3 条反思（其中 1 条归档）、5 个锚点（含绑定/未绑定的四种状态、1 个归档）→ 检查 overview 的当前数、状态分布、周期数和归档总数；覆盖 401、非法 range、归档前后 active/archived 变化；共 44 项断言全部通过（临时目录已清理）。
- 真实浏览器界面验收（隔离临时实例 + 合成数据）：在 1680×998 视口打开「概览」，看到反思 2 条、锚点 4 条、未关联 2 条、四种状态各 1 条、已归档 1 条反思/1 条锚点、周期新增 2/4/3；切换「最近7天」「最近30天」后标题与数据正常更新；真实用户数据未被触碰。
- 未做 GUI 自动化回归的部分：仅做了本次验收路径的真实浏览器点击与截图核对，无新增自动化 UI 测试框架。

## 7. 手动验收步骤（约 2 分钟）

1. 登录后进入「反思」→ 点击顶部「概览」。
2. 对照当前列表和锚点页，核对反思总数、锚点总数、未关联锚点数与当前状态分布。
3. 分别点击「最近7天」「最近30天」「全部」，确认按钮选中状态和「周期小结」标题变化。
4. 新增一条反思或锚点，或把一条锚点改状态，再回到「概览」查看数字是否变化。
5. 把一条反思或锚点归档，确认当前数量下降、已归档数量上升；恢复后数字再回来。
6. 开发者可另跑 `node --test tests/node8.integration.test.js` 验证时间窗口与鉴权。

## 8. 已知边界与后续

- **“评估”的边界**：当前交付的是统计型“周期小结”，没有评分、趋势图、对比结论或 AI 自动点评；如果需要这些，属于新的产品决策，不包含在本次 P4 实现中。
- 概览只统计当前活跃行与最后一次状态修改时间；不提供历史状态事件日志。
- 归档总数始终统计该账号全部已归档行，不随 7 天/30 天窗口变化。
- 仍为单账号本机使用，未做多用户 UI。
