# P2：锚点与只追加的版本历史交付说明

日期：2026-12-18。状态：实现、定向与全套自动测试、真实 DSH 界面验收、样例外清理均已完成；等待用户验收本节点，不启动 P3。

## 先用五句大白话交付

1. **做完了什么：** 反思里新增了锚点，一条反思可以写多个锚点；锚点可以创建、绑定、查看、编辑、删除，每次编辑只追加一个新版本，旧版本只读保留。
2. **你点哪里能试：** 点 DSH 左下角的 **Cadence**，进入 **反思**，点顶部的 **锚点**，再点 **写一个锚点**；选择一条反思、写下正文并创建。在锚点卡片点 **查看与编辑**，就能改正文、追加版本、看历史或删除。
3. **数据怎么保护：** 锚点创建后不能换绑；删除锚点会一并删掉它的全部版本历史；反思还绑着锚点时不能直接删除反思，界面会提示先处理锚点。锚点和版本都只属于当前账号，别人的一律按不存在处理（404）。
4. **验证结果：** 我在独立数据目录跑通模块启停、备份恢复、旧 P1 备份升级 002 和跨用户隔离，并在真实 DSH 中实际完成创建多条锚点、追加版本、只读历史、阻止删反思、删除锚点并清理自己的临时样例；27 项自动测试全部通过，原有真实反思没有改动。
5. **下一步做什么、有没有要决定的事：** 请你按下面的路径验收 P2，确认后我再按你的下一节点指令推进；目前没有需要你临时决定的事项，也没有开始 P3 的状态流转、评估、周期汇总、搜索或提醒。

## 1. 本节点只做了什么

### 已交付

- 在已有的 `reflection` 模块内增加锚点业务。manifest 版本从 `1.0.0` 升到 `1.1.0`，只向 `migrations` 追加 `002_anchors.sql`；`001_init.sql` 的哈希未改。
- 锚点由用户自己写正文并明确选择绑定的一条反思；一条反思可以有 0～多条锚点。系统不生成、不评分、不排序重要性，也不把锚点当提醒。
- 编辑锚点正文只会追加下一版本；原始正文、换行和缩进都按用户输入保存。旧版本没有编辑、覆盖或单独的删除接口，数据库还用触发器拒绝 `UPDATE anchor_versions`。
- 删除锚点永久删除该锚点及其全部版本；删除仍绑定着至少一条锚点的反思返回 `409 REFLECTION_HAS_ANCHORS`，不会自动删锚点或修改原文。
- 锚点与版本的查询、创建、更新和删除全部以 `user_id` 为条件；请求体不接受伪造的 `user_id`。绑定反射时也先核对反思归属。
- 界面在原 reflection 工作区内增加 **反思｜锚点** 顶部切换，保留既有反思界面；锚点列表独立呈现，新建和查看/编辑在右侧抽屉中完成，不把锚点表单堆回反思列表或原反思主页。
- 更新了内核生成的静态 Web 包与 DSH 客户端包，使真实 DSH 加载新界面；这只是打包已属于 reflection 模块的 UI。

### 明确没有做

- 没有 P3：没有锚点状态流转、状态字段、进度、评估、评分、周期汇总、统计图表、全文搜索、提醒/催促或其他三个业务模块。
- 没有锚点改绑、重新排序、优先级、标签、归档、恢复旧版本为当前版或删除单个历史版本的按钮/API。
- 没有改 `core.db` 的表结构，没有新增内核迁移（内核仍只有 `001_core_auth.sql`、`002_modules.sql`）；`core.db` 仅由既有模块迁移调度记录 reflection 已应用的新业务迁移。
- 没有把内核、其他模块或 DSH 引入 reflection 的服务端；模块仍只用内核交给它的 `ctx.db` 和 `ctx.router`，不直接开库、不鉴权、不读 core。

## 2. 文件树（本节点新增或更新）

```text
modules/reflection/
  manifest.json                        版本 1.1.0；迁移列表增加 002
  migrations/
    001_init.sql                       P1 原迁移，未修改
    002_anchors.sql                    本节点唯一新增 SQL：anchors、anchor_versions、索引、只追加触发器
  server/
    index.js                           P2 锚点校验、事务、版本追加、归属过滤、删除规则
  client/
    index.js                           既有 slot 注册，不需要新 slot
    ReflectionWorkspace.tsx            反思｜锚点切换，保留原反思交互，接入删除被阻止提示
    AnchorWorkspace.tsx                锚点列表、创建抽屉、编辑与只追加历史抽屉、删除确认
    ReflectionDrawer.tsx               右侧抽屉的无障碍与交互基础组件

packages/web-client/src/
  styles.ts                            锚点列表、标签页、抽屉与历史样式；热载时刷新注入的样式

packages/web-client/dist/web/         重新生成的独立 Web 静态产物
packages/dsh-plugin/client.js         重新生成的 DSH 客户端 bundle
packages/dsh-plugin/package.json      Cadence 自己的插件版本 0.1.5，用于加载新 bundle

tests/
  node4.integration.test.js            更新 P1 表清单断言，保留原 P1 验收
  node5.integration.test.js            新增 4 项 P2 集成验收

docs/05-anchors-p2-status.md            本说明
docs/evidence/
  node5-anchors-bound.webp             真实界面：同一条临时反思上的两条锚点
  node5-anchor-history.webp            真实界面：当前第 2 版 + 旧版只读历史
  node5-reflection-delete-blocked.webp 真实界面：仍有 2 条锚点时阻止删反思
  node5-anchor-deleted.webp             真实界面：删锚点后提示连同历史删除，其他锚点和原文保留
```

模块自己的数据只写入 `dataDir/modules/reflection.db`。没有新增额外 JSON 文件、缓存表或提醒任务；P2 不需要调度器，也不修改备份格式。

## 3. 数据模型：只新增 002

```sql
CREATE TABLE anchors (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  reflection_id TEXT NOT NULL REFERENCES reflections(id) ON DELETE RESTRICT,
  current_version_no INTEGER NOT NULL DEFAULT 1 CHECK (
    typeof(current_version_no) = 'integer' AND current_version_no >= 1
  ),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (id, user_id)
);

CREATE INDEX anchors_user_created
  ON anchors (user_id, created_at DESC);
CREATE INDEX anchors_user_reflection
  ON anchors (user_id, reflection_id);

CREATE TABLE anchor_versions (
  anchor_id TEXT NOT NULL,
  version_no INTEGER NOT NULL CHECK (
    typeof(version_no) = 'integer' AND version_no >= 1
  ),
  user_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  created_at TEXT NOT NULL,
  PRIMARY KEY (anchor_id, version_no),
  FOREIGN KEY (anchor_id, user_id)
    REFERENCES anchors(id, user_id) ON DELETE CASCADE
);

CREATE INDEX anchor_versions_user_anchor
  ON anchor_versions (user_id, anchor_id, version_no DESC);

CREATE TRIGGER anchor_versions_append_only
BEFORE UPDATE ON anchor_versions
BEGIN
  SELECT RAISE(ABORT, 'anchor versions are append-only');
END;
```

要点：

- `anchors` 的 `reflection_id` 没有唯一约束，所以同一条反思可绑定多条锚点；每条锚点只保存一个来源反思 id。PATCH 只接受 `body`，所以不存在改绑路径。
- 当前版正文保存在 `anchor_versions`，`anchors.current_version_no` 指向当前版。新建在同一个 `BEGIN IMMEDIATE` 事务里写入锚点行与第 1 版；编辑先插入 `N+1` 版，再以旧版本号作条件移动指针，冲突返回 `409 ANCHOR_VERSION_CONFLICT`。因此不会原地覆盖旧行，也不会跳过版本号。
- `anchors.current_version_no` 不设级联更新；仅删除 `anchors` 时，版本通过以 `(anchor_id, user_id)` 为键的复合外键级联删除。SQLite 外键约束已由内核在模块连接启用。
- `anchor_versions` 的 UPDATE 触发器连直接 SQLite 写入也会拒绝；表没有暴露版本写改删接口。删除锚点是用户明确确认后的历史清除例外。
- P2 不增加 core 表。新表的 `user_id` 在每个查询和写入中配合 id 校验归属；测试还人工插入另一个账号的私有行，确认不可见、不可读、不可改、不可删。

## 4. API 契约

以下路径都在模块已启用时挂载于 `/api/v1/m/reflection` 下；禁用或访问未挂载路径返回 404；未登录由内核先返回 401。成功为 JSON，失败保持 `{ "error": { "code": "...", "message": "..." } }`。

### 4.1 新增/变更的锚点端点

| 方法与相对路径 | 请求 | 成功响应 | 语义 |
|---|---|---|---|
| `GET /anchors` | 无 body | `200 { anchors: Anchor[] }` | 当前登录用户全部锚点，按创建时间新到旧；每项只给当前版正文和来源反思摘要，不返回其他用户的行 |
| `POST /reflections/:id/anchors` | `{ "body": "锚点正文" }` | `201 { anchor: Anchor }` | 在归当前用户的反思下新建；只创建第 1 版；来源反思不存在或不属于当前用户 → `404 REFLECTION_NOT_FOUND` |
| `GET /anchors/:id` | 无 body | `200 { anchor: Anchor, versions: Version[] }` | 当前版 + 完整版本历史；版本按 `versionNo DESC`；缺失或别人的 → `404 ANCHOR_NOT_FOUND` |
| `PATCH /anchors/:id` | `{ "body": "新正文" }` | `200 { anchor: Anchor }` | 仅在事务中追加下一版并切换当前指针；绑定、创建时间不变；原文没变 → `400 ANCHOR_UNCHANGED`；不能改 source；归属不符 → 404 |
| `DELETE /anchors/:id` | 无 body | `200 { deleted: true, id }` | 删除该锚点并级联删除全部版本；重复删除或别人的 → 404 |

没有单独的版本写接口。测试确认 `PATCH/DELETE /anchors/:id/versions/1` 和 `POST /anchors/:id/versions` 都是 404。

`Anchor` 响应形状：

```json
{
  "id": "uuid",
  "reflectionId": "uuid",
  "body": "当前版用户原文",
  "versionNo": 2,
  "createdAt": "ISO 时间（创建锚点时间）",
  "updatedAt": "ISO 时间（当前版写入时间）",
  "reflection": {
    "id": "uuid",
    "body": "绑定反思原文",
    "createdAt": "ISO 时间",
    "updatedAt": "ISO 时间"
  }
}
```

`Version` 响应形状：`{ versionNo, body, createdAt, current }`；当前版 `current:true`，旧版 `current:false`。当前版由当前指针计算，不是可写字段。

### 4.2 输入校验

- `body` 必填且必须是字符串；只含空白字符拒绝 `400 ANCHOR_BODY_INVALID`；最多 10000 个 Unicode 字符（按 code point 计）。非空白首尾空格、换行、缩进按原文保存，不 trim、不摘要、不自动改写。
- 请求必须是 JSON 对象；非对象 `400 INVALID_BODY`；锚点创建/编辑只接受 `body`，携带 `user_id`、`reflectionId`、版本号等额外字段一律 `400 FIELD_NOT_SUPPORTED`，不会用来定位或伪造归属。
- PATCH 提交与当前版完全相同的正文返回 `400 ANCHOR_UNCHANGED`，不产生空版本，也不更新 `updatedAt`。若同文本在写事务中已变成另一新版本，会再次检查并拒绝。
- 时间由服务端生成 ISO 文本；若同一毫秒内连续编辑，使用至少上一更新时间 + 1ms，保证版本/更新时间可区分顺序。

### 4.3 P1 反思删除的 P2 保护

- `DELETE /reflections/:id` 保留原有“当前用户存在该反思”的检查；删除前统计该反思的锚点数。大于 0 时事务抛 `409 REFLECTION_HAS_ANCHORS`，message 为：`这条反思还绑定着 N 条锚点。请先处理这些锚点，再删除反思；系统不会自动删除它们。`
- 被阻止时原文、维度标签、锚点和历史均不变；也没有先删除部分东西。删除全部锚点后，同一个删除接口可以正常删除反思。
- 这是服务端最后一道保护；UI 的确认后错误提示不是唯一防线。

## 5. 界面入口与验收路径

1. 在 DSH 点左下角 **Cadence**，进入左侧 **反思**；原来已有的反思列表仍可用。
2. 点内容上方的 **锚点** 标签，进入 **我的锚点**；初始没有锚点时显示说明。点右上角 **写一个锚点** 打开右侧抽屉。
3. 在抽屉的“绑定到哪条反思（创建后不能更改）”下拉里选择一条自己的反思，写下锚点正文，点 **创建锚点**。列表显示当前第 1 版和“来自反思”的原文摘要。
4. 要试一条反思多个锚点，再点 **写一个锚点**，选择和前一条相同的反思，写另一段不同正文并创建；两张锚点卡片各自存在。
5. 在某张锚点卡片点 **查看与编辑**：抽屉上方显示绑定反思原文且没有换绑控件；中间可改正文；下方 **版本历史** 列出当前版本和旧版本。改正文后点 **保存为新版本**，提示已保存为第 N 版且旧版本保留；重新打开可看到新版标“当前版本”，旧版标“历史 · 只读”。
6. 点卡片上的 **删除**：内联确认框会明确写“它的全部 N 个版本（含历史）都会被永久删除，无法找回。绑定它的反思原文不会被删除。”确认后该锚点消失；再打开剩余锚点，历史不会串到别的锚点。
7. 试删除保护：给某条反思保留至少一条锚点，切回 **反思**，对该反思点 **删除** 并点 **确认删除**。顶部会出现红色提示，写明仍绑定 G 条锚点并请先处理；卡片、原文和锚点都还在。把 G 条锚点全部删除后，再删除反思就能成功。

## 6. 自动验收结果

### 定向（先跑）

- `node --test --test-concurrency=1 tests/node5.integration.test.js`：**4/4 通过**。
- `node --test --test-concurrency=1 tests/node5.integration.test.js tests/node4.integration.test.js`：**7/7 通过**。

`tests/node5.integration.test.js` 的真实 HTTP + SQLite 实例覆盖：

1. **创建、多个锚点、版本与删除规则**：未登录 401；同一反思上创建多条锚点与另一条反思上的锚点并归并列表且倒序；正文保留首尾和中间空白换行；检查空、纯空白、超长、非字符串、伪造 user_id、不存在来源等校验；编辑同一正文拒绝；连续追加到 v3 时 v1/v2 的原文与时间逐项不变、当前标记正确；直接 SQLite UPDATE 旧版被 append-only 触发器拒绝且无单独版本写接口；禁用/启用 reflection 后当前锚点与历史仍在；删一个有历史的锚点后其版本清零而其他锚点历史保留；有绑定锚点时删反思返回 409 `REFLECTION_HAS_ANCHORS` 且原文、标签、锚点不动；处理后删除成功，其他反思与锚点不受影响。
2. **归属隔离。** 当前账号只看到自己的锚点。直接向同一测试库插入另一个账号的反思/锚点/版本后，当前账号对它 GET、PATCH、DELETE，或在别人的反思下 POST 锚点，以及试删别人的反思，都为 404 且错误码不泄露归属；验后数据库证明别人的行没有变化，自己的锚点仍可删。
3. **真实 P1 备份升级 002。** 用旧版本真实 reflection 源码与旧数据库生成两条含换行的反思、三个维度、四条关联并做 P1 时间的真正备份（归档里的 reflection 迁移历史只有 v1），恢复到一个新数据目录并重新登录；reflection 自动启用且 002 新表存在，module_migrations 为 `[1,2]`，旧反思 id/正文/时间/顺序、维度、关联数与旧列表逐项完全相同；随后能在旧反思上创建新锚点并编辑到 v2，证明不是只改了 schema。
4. **P2 备份与换目录恢复。** 源目录有两条同反思锚点，其中一条拥有三版历史（含换行）。做备份后继续追加 v4、删一条锚点、加一条反思，这些“快照后”的变化不出现在导入结果。在新数据目录恢复后重新登录，反思/维度/锚点及 v1–v3 全部正文与时间精确相等；恢复后继续编辑当前版从 3 追加到 4，不重用旧版本号，旧三版依旧保留且转为历史。

### 必要回归（后跑）

- `pnpm test`：**27/27 通过**，无失败/跳过，约 7.2 秒。分组为节点① 4、节点② 7、节点③ 9、节点④ 3、P2 4；覆盖认证、模块生命周期/服务释放、备份恢复/维护、P1 反思备份换目录与 P2 新链路。
- `pnpm run typecheck`：通过。
- `pnpm run build`：通过；独立 Web 构建与 DSH 客户端 bundle 均重新生成（本次产物约 302 kB 前端 JS；DSH bundle 130858 字节）。之后仅把 Cadence 自己的 `packages/dsh-plugin/package.json` 升为 `0.1.5` 元数据以便实际宿主重新载入，不改运行逻辑。

说明：自动测试使用独立临时目录和临时账号，每个场景有独立真实 Fastify 回环端口与 SQLite 文件；不存在拿真实用户库做测试清理的做法。

## 7. 真实 DSH 验收记录

环境：DSH Desktop 的任务内真实 Cadence 插件宿主，默认数据目录 `C:\Users\Administrator\dsh-reflect-data`，既有单账号 Joseph。真实用户原有 1 条反思、1 个维度是用户数据，本节点只用来核对未被改动，不作为测试输入。

### 升级前与加载

- 升级前只读核对：reflection.db 只有 `reflections`、`dimensions`、`reflection_dimensions`；core 的 reflection 模块 `enabled`、版本 `1.0.0`、error 为空；`module_migrations` 只有 v1；1 用户、1 启用会话、1 真实反思、1 维度。先保存了原 001 的 SHA-256 并确认未被改。
- 只把 release 的 `manifest.json`、`server/index.js`、`migrations/002_anchors.sql` 放入默认数据目录的 reflection 源目录，不移动、不重写数据库文件；然后通过 Cadence 插件禁用→启用，让真实宿主关闭旧资源、重新发现并启用 reflection `1.1.0`。启用时模块管理器只在原 reflection.db 上自动执行未应用的 002。
- 加载后只读核对：`modules` 行为 `enabled`、`1.1.0`、error 空；迁移记录为 v1 `001_init.sql`、v2 `002_anchors.sql`；出现 `anchors`、`anchor_versions`；`PRAGMA integrity_check = ok`；原 1 反思、1 维度、1 用户、1 活跃会话仍在。真实客户端也从旧 UI 换成可看到 **反思｜锚点** 的 P2 bundle。默认 dataDir 里没有放入其他测试模块或测试数据。

### 在真实界面完成的操作链

1. 从真实 DSH 点开 Cadence → 反思 → 锚点，看到 **我的锚点** 和在独立滚动容器里的 **写一个锚点**。用真实 UI 的 **写一条反思** 新建仅用于本节点验收的临时反思（正文有“P2验收临时”标记，无维度）；旧用户反思仍显示在列表。
2. 打开锚点抽屉，下拉只选择该临时反思（不是用户原有反思），写“先做好眼前这一小步，不急着想完整。”创建成功，列表显示当前第 1 版和来自临时反思的原文。
3. 再建第二条锚点，仍选同一条临时反思，写“每天留十分钟，慢下来听听自己。”；列表显示共两条，都绑定同一条临时反思。见 [同反思多条锚点](evidence/node5-anchors-bound.webp)。
4. 打开第一条锚点的 **查看与编辑**：上方绑定反思只读，下方初始历史共 1 版。改正文为含换行的第二版（保留第一段并新增“今天先完成最小的那一步。”），点 **保存为新版本**；界面提示“已保存为第 2 版；旧版本仍留在版本历史里。”重新打开抽屉看到“共 2 版 · 新的在上”：第 2 版标 **当前版本**，第 1 版仍保留原正文与原时间并标 **历史 · 只读**；没有覆盖或删除单版的控件。见 [版本历史](evidence/node5-anchor-history.webp)。
5. 在反思页对临时反思点 **删除 → 确认删除**：真实界面显示后端保护信息“这条反思还绑定着 2 条锚点。请先处理这些锚点，再删除反思；系统不会自动删除它们。”卡片和原文仍在。见 [删除被阻止](evidence/node5-reflection-delete-blocked.webp)。
6. 回到锚点页删除有 2 个版本的第一条锚点：确认框明确告知全部 2 个版本含历史永久删除、绑定反思原文不删；确认后界面提示“锚点及其全部版本历史已删除；反思原文和其他锚点都还在。”列表只剩第二条锚点，数据库确认第一条锚点及 2 条版本全删、第二条锚点与其 1 个版本仍在。见 [删除锚点后的提示](evidence/node5-anchor-deleted.webp)。
7. 删除最后一条临时锚点后，锚点列表为 0；此时回反思页可正常删除该临时反思，提示“这条反思已删除”。随后重新打开模块，只剩用户原有反思。整个真实数据库终检：reflection 仍 enabled `1.1.0`、迁移 v1+v2、integrity ok；reflections=1、dimensions=1、anchors=0、anchor_versions=0、users=1、活跃 sessions=1；原真实反思 id 不变且界面仍显示其原文与标签。验收没有改真实用户密码，没有注销其原会话，没有覆盖其原反思或维度。

边界说明：本节点只验证和交付锚点/版本功能。P1 的备份恢复维护机制继续沿用，没有在本节点重做；跨数据的旧版升级和完整历史往返由上面的隔离集成测试覆盖，真实默认目录只验证了本地 002 升级、UI 操作链、清理与源数据保留。
