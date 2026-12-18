# 节点④：reflection P1 交付说明

日期：2026-12-18。状态：实现、独立数据目录验收、真实 DSH 界面验收与清理均已完成，等待用户验收本节点。

## 先用五句大白话交付

1. **做完了什么：** 反思现在可以从 DSH 打开，自己写正文并保存，之后能回看、按自己创建的维度筛选、改正文、删反思；维度也能新建、改名和删除。
2. **你点哪里能试：** 点 DSH 左下角的 **Cadence**，再点左侧 **反思**；在上方写正文、填新维度名或选择已有维度，然后点 **保存反思**。下方的 **我的反思** 用来筛选、编辑和删除，右侧的 **我的维度** 用来管理标签。
3. **数据放在哪里：** reflection 通过真正的模块管理器启用，数据在自己的 `modules/reflection.db`；我还在一个完全独立的数据目录中恢复了备份，列表、原文、维度、标签关联和筛选结果与备份时一致，恢复后还能继续编辑和删除。
4. **下一步做什么：** 等你确认节点④验收通过后，再按顺序讨论 P2 的锚点和版本；本节点没有做锚点、全文搜索、统计、周期汇总、提醒或其他三个模块。
5. **有没有要你决定的事：** 只有一件——节点④是否验收通过、是否可以进入 P2；目前没有其他待定实现项。

## 1. 范围与真正落地的东西

### 已交付

- reflection 是 `modules/reflection/` 下的业务模块，manifest 声明 `id: reflection`、`version: 1.0.0`、`core: ^1.0.0`、`apiPrefix: /api/v1/m/reflection`、`dataFile: modules/reflection.db`。
- 业务仅有：用户原文的录入、列表、单条查看、编辑、删除；用户维度的创建、改名、删除；按单个用户维度筛选反思；录入或编辑时选择已有维度，或用逗号/顿号分隔直接输入维度名。
- 新维度名只来自用户输入。已有同名维度直接复用，不自动生成标签、不评分、不总结、不补写正文，也不替用户判断重要性或优先级。
- 界面保持简洁可用：暖色纸面、清楚的状态反馈、二次删除确认；没有动效工程或美学原型。
- 默认数据目录 `~/dsh-reflect-data/` 已放入 release 的 reflection 文件快照并经真实模块管理器启用；真实 DSH 中 Joseph 的账号数据保留，验收产生的反思与维度样例已全部删除。

### 本节点明确没有做

- 没有锚点表、锚点版本、锚点接口，也没有为 P2 预埋业务表；只保留 P2 会使用的用户原文和用户维度。
- 没有全文搜索、统计、周期汇总、评估、提醒或其他催促功能；没有默认开启任何提醒。
- 没有修改另外三个模块的容量、功能或表结构；它们仍只是可插拔名额。
- 没有给维度增加评分、权重、层级、自动分类或系统预设语义。它们是普通标签，唯一性只在同一用户内按不区分大小写判断。

## 2. 文件树（本节点新增与相关集成）

```text
modules/reflection/
  manifest.json                       模块契约与 uiSlots 声明
  migrations/
    001_init.sql                      本模块唯一的业务迁移
  server/
    index.js                          模块注册、校验、事务与 REST 路由
  client/
    index.js                          向模块系统声明 nav.primary / page.reflection
    ReflectionWorkspace.tsx           模块自己的 React 工作区，只通过 API 读写

tests/
  node4.integration.test.js           3 个 reflection 集成验收

packages/web-client/src/
  module-workspaces.ts                shell 按已激活的 moduleId 挂载模块 UI
  App.tsx                             反射工作区挂载点、slot 激活门控与刷新
  styles.ts                           简洁可用的反思界面样式

packages/web-client/dist/web/         重新生成的独立 Web 构建产物
packages/dsh-plugin/client.js         重新生成的 DSH 客户端 bundle
packages/dsh-plugin/package.json      版本 0.1.4，用于真实 DSH 加载新 bundle

docs/04-reflection-status.md          本文件
docs/evidence/
  node4-reflection-working.webp       真实界面：编辑后、维度筛选、改名与维度删除反馈
  node4-reflection-empty-ready.webp   清理样例后的真实界面：空数据、模块保持启用
```

交付机制：

- `modules/reflection/client/index.js` 的 `register(ctx)` 只负责注册 manifest 中声明的两个 slot：`nav.primary`（`reflection.nav`）和 `page.reflection`（`reflection.page`）。它创建 `AbortController`，通过 `ctx.onDispose` 和返回的清理函数终止。
- shell 只有在模块已启用且相应 slot 仍处于活动状态时，才通过 `moduleWorkspaceFor(activeSlot.moduleId)` 挂载 `ReflectionWorkspace`。禁用 reflection 后路由和 slot 消失，工作区不再可达。
- `ReflectionWorkspace.tsx` 属于 reflection 模块，不连接数据库、不读写 `core.db`、不直接访问内核或其他模块；它的读写只通过本地 API 并携带 Cadence 登录会话。
- 服务端模块注册只使用内核给的 `ctx.db`、`ctx.router`、`ctx.logger`；没有导入内核或其他模块，没有自行鉴权、开库、后台定时器或外部进程。它没有 `provides` / `consumes`，本节点没有新增模块间服务调用。

## 3. API 契约

### 公共约定

- 全部端点位于 `/api/v1/m/reflection` 下，由模块在启用后挂载；禁用或卸载后返回 404。未登录由内核网关返回 401。
- 成功响应为 JSON；失败保持统一信封 `{"error":{"code":"…","message":"…"}}`。例如非法正文是 400 `REFLECTION_BODY_INVALID`，重名维度是 409 `DIMENSION_EXISTS`，访问不存在的或不归当前用户的资源是 404。
- `userId` 只从内核已认证的 `request.cadence.user.id` 取得，接口不接受 `user_id`。所有查询写操作都带当前用户条件。未知字段返回 400 `FIELD_NOT_SUPPORTED`。

响应中的对象形状：

```text
Reflection = {
  id: string,
  body: string,                  // 用户原文，保留换行、缩进和首尾空白
  createdAt: ISO 时间字符串,
  updatedAt: ISO 时间字符串,
  dimensions: [{ id, name }]     // 按名称排序的当前维度
}

Dimension = {
  id: string,
  name: string,
  createdAt: ISO 时间字符串,
  updatedAt: ISO 时间字符串,
  reflectionCount: number        // 当前用户关联此维度的反思数
}
```

### 反思

| 方法与路径（相对模块前缀） | 请求 | 成功响应与行为 |
|---|---|---|
| `GET /reflections` | 可选查询参数 `?dimensionId=<id>` | `200 { reflections: Reflection[] }`。无筛选时按创建时间新到旧；筛选只返回当前用户、且关联该当前用户维度的反思，同样新到旧。空结果为空数组。非法格式 400 `FILTER_INVALID`；维度不存在或不归当前账号 404 `DIMENSION_NOT_FOUND`。 |
| `GET /reflections/:id` | — | `200 { reflection: Reflection }`；不存在或属于别人 404 `REFLECTION_NOT_FOUND`。 |
| `POST /reflections` | `{ body, dimensionIds?, newDimensionNames? }` | `201 { reflection: Reflection }`。`body` 必填、非空且最多 10000 个 Unicode 字符；按用户输入原样保存。维度字段可选；`newDimensionNames` 中的名字去首尾空白、忽略大小写后与已有维度匹配，匹配则复用，否则为当前用户创建。 |
| `PATCH /reflections/:id` | 至少含 `body`、`dimensionIds`、`newDimensionNames` 中一个；其他未知字段拒绝 | `200 { reflection: Reflection }`。只改 `body` 时原标签关联保持不变；只提交维度相关字段时原文保持不变，任何写回仍保存原文不是摘要。只要提交了 `dimensionIds` 或 `newDimensionNames`，标签集合就整体替换为两者解析后的并集；省略的一类按空列表处理。正文与标签写入同一事务，失败不会改一半。空对象 400 `REFLECTION_UPDATE_EMPTY`。 |
| `DELETE /reflections/:id` | — | `200 { deleted: true, id }`。删除反思及其标签关联；不删除维度本身。不存在或不属于当前用户 404 `REFLECTION_NOT_FOUND`。 |

### 维度

| 方法与路径（相对模块前缀） | 请求 | 成功响应与行为 |
|---|---|---|
| `GET /dimensions` | — | `200 { dimensions: Dimension[] }`，包含尚无任何反思的维度，按名称不区分大小写排序。 |
| `POST /dimensions` | `{ name }` | `201 { dimension: Dimension }`。名字去首尾空白，1–40 个 Unicode 字符，不能含换行或其他控制字符；同用户已有同名（不区分大小写）则 409 `DIMENSION_EXISTS`。 |
| `PATCH /dimensions/:id` | `{ name }` | `200 { dimension: Dimension }`。只改标签名，不重建关联；已关联的反思立即显示新名。同名冲突 409 `DIMENSION_EXISTS`，不存在或非本人 404 `DIMENSION_NOT_FOUND`。 |
| `DELETE /dimensions/:id` | — | `200 { deleted: true, id }`。删除维度及其与反思的关联；反思正文、其他维度和其他反思全部保留。重复删除 404 `DIMENSION_NOT_FOUND`。 |

### 约束与错误边界

- 一次提交的 `dimensionIds`、`newDimensionNames` 各最多 32 项，且在忽略重复后一条反思最多关联 32 个维度；超出返回 400 `REFLECTION_DIMENSIONS_TOO_MANY`。正文超过 10000 字符或空白正文返回 400 `REFLECTION_BODY_INVALID`；非法名字返回 400 `DIMENSION_NAME_INVALID`，列表格式错误分别返回 `DIMENSION_IDS_INVALID` / `DIMENSION_NAMES_INVALID`。
- 引用的全部已有维度必须在改正文、建新标签或写关联之前验证属于当前用户。任一 ID 属于别人，返回 404 `DIMENSION_NOT_FOUND`；即使同一请求还带自己的合法 ID 或新名字，也不会留下新标签或修改。
- 反思与标签的增改在一个 SQLite `BEGIN IMMEDIATE` 事务中完成，任何校验、约束或写入错误都回滚全部改动，包括同次请求中新建的维度。
- 删除维度只删除 `reflection_dimensions` 关联，不修改任何 `reflections.body`。删除反思只删除自己的 `reflection_dimensions`，不删除 `dimensions`。

## 4. SQL schema 与数据所属

节点④没有新的 core 迁移；`core.db` 仍是版本 1（认证）与版本 2（模块）。节点④的 reflection 迁移是 `modules/reflection/migrations/001_init.sql`，由模块管理器在启用 reflection 时应用到模块自己的 `modules/reflection.db`，并把文件名、校验和、版本记入 core 的 `module_migrations`（`module_id='reflection'`, `version=1`, `filename='001_init.sql'`）。

```sql
CREATE TABLE reflections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX reflections_user_created ON reflections (user_id, created_at DESC);

CREATE TABLE dimensions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE CHECK (
    length(trim(name)) > 0 AND length(trim(name)) <= 40
  ),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, name)
);
CREATE INDEX dimensions_user_name ON dimensions (user_id, name);

CREATE TABLE reflection_dimensions (
  reflection_id TEXT NOT NULL REFERENCES reflections(id) ON DELETE CASCADE,
  dimension_id TEXT NOT NULL REFERENCES dimensions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  PRIMARY KEY (reflection_id, dimension_id)
);
CREATE INDEX reflection_dimensions_user_dimension
  ON reflection_dimensions (user_id, dimension_id);
CREATE INDEX reflection_dimensions_reflection
  ON reflection_dimensions (reflection_id);
```

三张业务表都在 `modules/reflection.db`，且每张都带 `user_id`。`core.db` 中没有这些表；只有内核的表和模块清单/迁移记录。`reflections` 无级联到 `dimensions`；两层关联通过连接表及外键级联清理。维度名字的唯一约束由表上的 `NOCASE` 保证，接口归一化后仍遵守该约束。

## 5. 你现在可以怎么点、刚才真实验收了什么

### 可操作路径

1. 打开 DSH，点左下角带绿色 C 的 **Cadence**。
2. 用现有本机账号登录；本次在真实桌面里使用的是已登录的 Joseph，没有改动账号或密码。首次使用新数据目录时仍按之前的首次设置流程创建本机账号。
3. 点左侧 **反思**。右侧 **我的维度** 可先输名字点 **新建**；也可以不先建，直接写正文。
4. 在 **反思正文** 写自己的内容（最多 10000 字符）。在 **用已有维度标记** 勾选需要的一个或多个；或在 **直接输入新维度名** 用逗号/顿号分隔输入名字，下方预览会显示将使用哪些名字。不选也不填也可以保存。
5. 点 **保存反思**，下方 **我的反思** 出现正文卡片和标签。多写几条可见新到旧排列。
6. 在列表右上 **按维度筛选** 选某个标签，列表和计数只显示该维度下的反思；切回全部维度显示全部。
7. 每张卡片有 **编辑**：可改正文、增减标签或添加新标签；保存后标记“已编辑”。**删除** 需在卡片内再次确认。
8. 右侧每个维度有 **改名** 和 **删除**。改一个名字，所有使用它的反思都显示新名、筛选键保持；删除一个正在使用的维度会确认并说明不会删除反思原文和其他维度。

### 2026-12-18 真实 DSH 界面验收记录

通过真实模块管理 API 启用 reflection 后，界面出现左栏 **反思**；该入口来自新启用的 reflection 模块 slot，而不是写死在壳里的一个静态页面。随后直接在 DSH 里完成：

- **录入原文与维度：** 第一条写入 47 字符的多段中文正文，含空行和首尾句号，用逗号输入两个新维度 `成长，阅读`；保存后提示已保存，出现卡片，右侧两个维度各计 1。右侧面板又独立新建 `睡前`，计数 0，证明可以只建标签不写反思。
- **已有维度选择 + 直接输入新名：** 第二条写入 27 字符、两行正文，勾选已有 `睡前`，同时输入 `阅读、平静`。保存后 `睡前` 与 `阅读` 都关联第二条，`阅读` 总数变 2（复用了已有维度而非重复创建），`平静` 新建，`成长` 仍只关联第一条。列表保留正文换行。
- **筛选：** 选择 `阅读（2）` 显示两条；选择 `睡前（1）` 只显示第二条。
- **编辑保留关联：** 在筛选后的第二条点编辑，表单回填原正文和原有三个维度；在原文后追加一段，保存后卡片标“已编辑”，正文为追加后的内容，标签仍为 `平静 / 睡前 / 阅读`，当前 `睡前` 筛选仍能筛到它。
- **维度改名：** 把 `平静` 改名为 `心安`，提示原关联保持；第二条标签立即显示 `心安`，右侧 `心安` 仍计 1。
- **删除正在使用的维度：** 删除 `成长`，确认框明确提示反思原文和其他维度不会删除；确认后提示维度已删除，第一条原文仍在（仍关联 `阅读`），右侧列表不再出现 `成长`。
- **删除反思：** 在 `睡前（1）` 筛选结果里删除第二条，经二次确认后出现删除提示；筛选值变为 `睡前（0）`，列表显示该维度下暂无反思，右侧 `睡前` 和 `心安` 计数归零但仍存在，`阅读` 仍有第一条，说明删除反思没有删标签或别的反思。
- **清理样例：** 验收后通过带临时短期会话的真实 API 删除剩余的验收原文与三个验收维度，临时会话哈希已从数据库删除；没有动 Joseph 账号或其他真实数据。最终真实读取结果：reflection 模块 `state=enabled`、`error=null`、`version=1.0.0`；core 用户数 1；reflection 库 `reflections=0`、`dimensions=0`、`reflection_dimensions=0`；核心及模块库 `integrity_check=ok`；`module_migrations` 有 reflection 的 `001_init.sql`。重新打开 Cadence → 反思可以看到干净、可输入的空工作区。

界面证据见：

- [编辑、筛选、改名后的真实界面](</F:/dshworkspace/Cadence/docs/evidence/node4-reflection-working.webp>)：`睡前（1）` 只显示编辑后的第二条，正文追加内容与 `心安 / 睡前 / 阅读` 标签可见。截图中左上角小块是 Windows 的窗口悬停预览，不是 Cadence 控件。
- [清理完成后的真实界面](</F:/dshworkspace/Cadence/docs/evidence/node4-reflection-empty-ready.webp>)：已无样例，仍处于可用反思工作区。所有样例只用于验收，现已从真实数据中删除。

## 6. 独立数据目录、备份导入与后续操作验收

自动化验收不依赖真实 DSH 或 Joseph 数据。每个用例在独立临时数据目录中启动真正的模块管理器和本地 Fastify 服务，通过真实认证与模块生命周期操作。

### 全生命周期与业务规则

- 初次发现时 reflection 是 `discovered`，未启用时模块路由 404、没有 reflection slot。经真实 `/enable` 后出现 `nav.primary` 和 `page.reflection`，路由可达。
- 新账号初始反思和维度列表均为空。可通过维度端点单独建 `Work`、`学习`；重复大小写变体返回 409。
- 原文首尾空白、开头换行、中间中文标点与缩进都逐字符保留；一次提交里重复的新名（含前后空格）去重，并复用已有同名维度；另一条反思引用同名标签得到同一维度 id。
- 列表新到旧及维度筛选结果正确；只改正文不提交维度字段时标签不变且原文不变；只提交维度改动时原文不变；同时提交时两者和关联一起成功。
- 空正文、仅空白、10001 字符、非数组 ID、非法名字、伪造 `user_id`、未知字段、空 PATCH 等全部 400；非法请求后原数据仍在。
- 改名保留关联且旧名可以再次使用；删除在用维度只解除标签，不改反思正文；删除反思后重复删除 404，其他记录保留。
- 真实禁用后模块路由 404、reflection 的两个 slot 都消失，而 `modules/reflection.db` 中原文和维度仍在；重新启用同一条原文仍可读；卸载后文件/数据保留。独立验收库只存在三张业务表，core 不含这三张表，core 有一条模块迁移记录。

### 归属隔离与整笔回滚

- 测试在独立验收库直接种入另一个用户的私密反思、维度与关联，当前账号列表看不到；对别人的反思查/改/删、对别人的维度筛选/改名/删都 404。
- 用别人的维度 ID 新建或编辑、混入自己的合法 ID 同时附带别人的 ID，整笔被拒 404；同笔请求中新的标签名没有落库，目标反思正文与既有标签保持不变，别人行也不变。
- 用 32 个新名字再加一个已有维度超过 32 条上限，新建和 PATCH 都返回 400 `REFLECTION_DIMENSIONS_TOO_MANY`；正文、标签关联和维度表整体回滚（新建请求连反思也未插入）。

### 换数据目录导入备份

该用例在源数据目录建立第二个本机账号、启用真实 reflection 模块，写入含换行的两条保留反思及一条将删除的草稿，改过一条正文并重建标签关联，删过草稿和某维度；随后通过已实现的 `POST /api/v1/backups` 创建备份并从下载端点取得 ZIP，确认其中包含 `core.db` 和 `modules/reflection.db`。之后在源目录快照之后再写一条，确保它不应出现在导入结果中；关闭源运行时。

目标目录是另一个干净数据目录，仅放同版本 reflection 模块源文件，启动新运行时，先建立临时接收账号；带登录认证上传该 ZIP 到 `/api/v1/restore`。验收结果：

- 恢复成功、旧临时接收账号令牌失效、要求重新登录；用备份中的原账号和密码可以重新登录并拿到不同令牌。
- 目标目录读出的全部反思（顺序、原文含换行、编辑后正文、id、时间）、已删除的草稿不存在、全部维度及计数都与备份时的源列表逐项相等；按原维度 id 筛选的列表也相等。
- reflection 在目标目录仍为 `enabled`，两个 slot 存在，不是只读的冻结数据。导入后还能继续 PATCH 原文并保留所留维度、按该维度筛选、删除另一条；再禁用时路由恢复 404。未出现 orphan。

## 7. 自动化与构建结果

执行环境：Windows，Node v22.22.1 的 `node:sqlite`，仓库工作目录 `F:\dshworkspace\Cadence`。源代码目录不是 git 仓库，变更直接落在工作区文件与重建产物中。

| 命令 | 结果 |
|---|---|
| `node --test --test-concurrency=1 tests/node4.integration.test.js` | 3 / 3 通过 |
| `pnpm test` | 23 / 23 通过（节点① 4、节点② 7、节点③ 9、节点④ 3），全套约 5 秒，无失败 |
| `pnpm run typecheck` | 通过 |
| `pnpm run build` | 通过：独立 Web 构建与 DSH 客户端 bundle 均重新生成 |

自动化测试覆盖的是真实 SQLite 文件、真实本地 HTTP 认证、真实内置模块生命周期、真实备份 ZIP 与真实恢复流程，没有 mock 数据库或 mock 路由。真实 DSH 桌面又单独验证了可视化操作链；两套验收的样例都已清理或位于临时目录，不会污染默认数据目录。

## 8. 交付边界与确认点

- 本节点完成了 reflection P1 的业务闭环及要求的换数据目录导入验收，没有进入 P2，也没有在代码里预留锚点业务表或半成品接口。
- 系统只保存、组织、展示、筛选和返回用户输入；没有优先级判断、自动锚点、自动改写、验收用户结果或默认催促。
- 等待用户确认节点④是否验收通过。确认前不开始 P2，也不开始其他三个模块或美学打磨。
