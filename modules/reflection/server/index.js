import crypto from 'node:crypto';

const MAX_BODY_CHARS = 10_000;
const MAX_ANCHOR_CHARS = 10_000;
const MAX_NAME_CHARS = 40;
const MAX_REFLECTION_LINKS = 32;
const MAX_ANCHOR_CHANGES = 100;
const MAX_NEW_NAMES = 32;
const MAX_SEARCH_CHARS = 200;
const SEARCH_SNIPPET_CHARS = 120;
const ANCHOR_STATUSES = Object.freeze(['未验证', '验证中', '已确认', '已放弃']);
const OVERVIEW_RANGES = Object.freeze({ all: null, '7d': 7, '30d': 30 });
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

class ReflectionProblem extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function problem(status, code, message) {
  throw new ReflectionProblem(status, code, message);
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function inputBody(value) {
  if (!isRecord(value)) problem(400, 'INVALID_BODY', '请求正文必须是 JSON 对象。');
  return value;
}

function onlyFields(body, allowed) {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      problem(400, 'FIELD_NOT_SUPPORTED', `不支持字段：${key}`);
    }
  }
}

function normalizeBody(value) {
  if (typeof value !== 'string' || !value.trim() || [...value].length > MAX_BODY_CHARS) {
    problem(
      400,
      'REFLECTION_BODY_INVALID',
      `耳语正文不能为空，且最多 ${MAX_BODY_CHARS} 个字符。`,
    );
  }
  // Store what the user wrote, including line breaks and leading indentation.
  return value;
}

function normalizeAnchorBody(value) {
  if (typeof value !== 'string' || !value.trim() || [...value].length > MAX_ANCHOR_CHARS) {
    problem(
      400,
      'ANCHOR_BODY_INVALID',
      `锚点正文不能为空，且最多 ${MAX_ANCHOR_CHARS} 个字符。`,
    );
  }
  // Keep the user's line breaks and indentation exactly as written.
  return value;
}

function normalizeName(value) {
  if (typeof value !== 'string') {
    problem(400, 'DIMENSION_NAME_INVALID', `维度名必须是 1–${MAX_NAME_CHARS} 个字符。`);
  }
  const name = value.trim();
  if (!name || CONTROL_CHARS.test(name) || [...name].length > MAX_NAME_CHARS) {
    problem(
      400,
      'DIMENSION_NAME_INVALID',
      `维度名必须是 1–${MAX_NAME_CHARS} 个字符，不能包含换行或控制字符。`,
    );
  }
  return name;
}

function normalizeNewNames(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_NEW_NAMES) {
    problem(400, 'DIMENSION_NAMES_INVALID', `一次最多填写 ${MAX_NEW_NAMES} 个新维度名。`);
  }
  const result = [];
  const seen = new Set();
  for (const raw of value) {
    const name = normalizeName(raw);
    const key = name.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(name);
    }
  }
  return result;
}

function normalizeDimensionIds(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_REFLECTION_LINKS) {
    problem(400, 'DIMENSION_IDS_INVALID', '维度选择格式不正确或数量过多。');
  }
  const result = [];
  const seen = new Set();
  for (const raw of value) {
    if (typeof raw !== 'string' || !raw.trim() || raw.length > 100) {
      problem(400, 'DIMENSION_IDS_INVALID', '维度选择格式不正确。');
    }
    const id = raw.trim();
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

function normalizeAnchorStatus(value) {
  if (typeof value !== 'string' || !ANCHOR_STATUSES.includes(value)) {
    problem(400, 'ANCHOR_STATUS_INVALID', `锚点状态只能是：${ANCHOR_STATUSES.join('、')}。`);
  }
  return value;
}

function normalizeAnchorId(value, label) {
  if (typeof value !== 'string' || !value.trim() || value.length > 100) {
    problem(400, 'ANCHOR_CHANGE_INVALID', `${label}的标识格式不正确。`);
  }
  return value.trim();
}

function normalizeAnchorChanges(value) {
  if (value === undefined) return null;
  const changes = inputBody(value);
  onlyFields(changes, ['create', 'bind', 'unbind']);
  const create = changes.create ?? [];
  const bind = changes.bind ?? [];
  const unbind = changes.unbind ?? [];
  if (![create, bind, unbind].every(Array.isArray)) {
    problem(400, 'ANCHOR_CHANGE_INVALID', '锚点变更格式不正确。');
  }
  if (create.length + bind.length + unbind.length > MAX_ANCHOR_CHANGES) {
    problem(400, 'ANCHOR_CHANGE_TOO_MANY', `一次保存最多包含 ${MAX_ANCHOR_CHANGES} 项锚点变更。`);
  }
  const seen = new Set();
  const remember = (id) => {
    if (seen.has(id)) {
      problem(400, 'ANCHOR_CHANGE_INVALID', '同一条锚点在本次保存中出现了多次。');
    }
    seen.add(id);
  };
  return {
    create: create.map((entry) => {
      const item = inputBody(entry);
      onlyFields(item, ['body']);
      return { body: normalizeAnchorBody(item.body) };
    }),
    bind: bind.map((entry) => {
      const item = inputBody(entry);
      onlyFields(item, ['id', 'fromReflectionId']);
      const id = normalizeAnchorId(item.id, '待选锚点');
      remember(id);
      const from = item.fromReflectionId;
      if (from !== null && (typeof from !== 'string' || !from.trim() || from.length > 100)) {
        problem(400, 'ANCHOR_CHANGE_INVALID', '待选锚点的原归属格式不正确。');
      }
      return { id, fromReflectionId: from === null ? null : from.trim() };
    }),
    unbind: unbind.map((entry) => {
      const id = normalizeAnchorId(entry, '待移出锚点');
      remember(id);
      return id;
    }),
  };
}

function normalizeSearchQuery(value) {
  if (value === undefined) return '';
  if (typeof value !== 'string') {
    problem(400, 'SEARCH_QUERY_INVALID', '搜索关键词格式不正确。');
  }
  const query = value.trim();
  if ([...query].length > MAX_SEARCH_CHARS) {
    problem(400, 'SEARCH_QUERY_TOO_LONG', `搜索关键词最多 ${MAX_SEARCH_CHARS} 个字符。`);
  }
  return query;
}

function normalizeOverviewRange(value) {
  if (value === undefined) return 'all';
  if (typeof value !== 'string' || !Object.hasOwn(OVERVIEW_RANGES, value)) {
    problem(400, 'OVERVIEW_RANGE_INVALID', '时间范围只能选择全部、最近7天或最近30天。');
  }
  return value;
}

function normalizeArchivedFilter(value) {
  if (value === undefined || value === 'false' || value === '0') return false;
  if (value === 'true' || value === '1') return true;
  problem(400, 'FILTER_INVALID', '归档筛选只能选择进行中或已归档。');
}

function escapeLike(value) {
  return value.replace(/[!%_]/g, '!$&');
}

/**
 * Return only a window of the user's actual current body around the first
 * literal occurrence. Nothing is rewritten or generated; ellipses mark cuts.
 */
function searchExcerpt(body, query) {
  const characters = [...body];
  const queryLength = [...query].length;
  const maxLength = Math.max(SEARCH_SNIPPET_CHARS, queryLength);
  if (characters.length <= maxLength) return body;
  const unitIndex = body.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  const foldedHit = unitIndex < 0 ? 0 : [...body.slice(0, unitIndex)].length;
  let start = Math.max(0, foldedHit - Math.floor((maxLength - queryLength) / 2));
  if (start + maxLength > characters.length) start = characters.length - maxLength;
  const end = Math.min(characters.length, start + maxLength);
  return `${start > 0 ? '…' : ''}${characters.slice(start, end).join('')}${end < characters.length ? '…' : ''}`;
}

function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Preserve the original error; the kernel owns the connection lifecycle.
    }
    throw error;
  }
}

/**
 * Reflection P1 owns only its own ctx.db. There is no direct core or other
 * module access, no auth logic, and no background work. The host supplies the
 * authenticated user id on each request.
 */
export function register(ctx) {
  const { db, router, logger } = ctx;
  let disposed = false;

  const reflectionRows = db.prepare(
    `SELECT id, user_id, body, created_at, updated_at, archived_at
       FROM reflections
      WHERE user_id = ? AND archived_at IS NULL`,
  );
  const reflectionRowsArchived = db.prepare(
    `SELECT id, user_id, body, created_at, updated_at, archived_at
       FROM reflections
      WHERE user_id = ? AND archived_at IS NOT NULL`,
  );
  const reflectionById = db.prepare(
    `SELECT id, user_id, body, created_at, updated_at, archived_at
       FROM reflections
      WHERE id = ? AND user_id = ?`,
  );
  const insertReflection = db.prepare(
    `INSERT INTO reflections (id, user_id, body, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const updateReflectionBody = db.prepare(
    `UPDATE reflections SET body = ?, updated_at = ?
      WHERE id = ? AND user_id = ?`,
  );
  const setReflectionArchived = db.prepare(
    'UPDATE reflections SET archived_at = ? WHERE id = ? AND user_id = ?',
  );
  const deleteReflectionRow = db.prepare(
    'DELETE FROM reflections WHERE id = ? AND user_id = ?',
  );
  const reflectionDimensions = db.prepare(
    `SELECT d.id, d.name
       FROM reflection_dimensions rd
       JOIN dimensions d
         ON d.id = rd.dimension_id AND d.user_id = rd.user_id
      WHERE rd.reflection_id = ? AND rd.user_id = ?
      ORDER BY d.name COLLATE NOCASE, d.id`,
  );
  const clearReflectionDimensions = db.prepare(
    'DELETE FROM reflection_dimensions WHERE reflection_id = ? AND user_id = ?',
  );
  const insertReflectionDimension = db.prepare(
    `INSERT INTO reflection_dimensions (reflection_id, dimension_id, user_id)
     VALUES (?, ?, ?)`,
  );

  const dimensionRows = db.prepare(
    `SELECT d.id, d.name, d.created_at, d.updated_at,
            COUNT(r.id) AS reflection_count
       FROM dimensions d
       LEFT JOIN reflection_dimensions rd
         ON rd.dimension_id = d.id AND rd.user_id = d.user_id
       LEFT JOIN reflections r
         ON r.id = rd.reflection_id AND r.user_id = rd.user_id
        AND r.archived_at IS NULL
      WHERE d.user_id = ?
      GROUP BY d.id
      ORDER BY d.name COLLATE NOCASE, d.id`,
  );
  const dimensionById = db.prepare(
    `SELECT d.id, d.name, d.created_at, d.updated_at,
            (SELECT COUNT(*) FROM reflection_dimensions rd
               JOIN reflections r
                 ON r.id = rd.reflection_id AND r.user_id = rd.user_id
                AND r.archived_at IS NULL
              WHERE rd.dimension_id = d.id AND rd.user_id = d.user_id) AS reflection_count
       FROM dimensions d
      WHERE d.id = ? AND d.user_id = ?`,
  );
  const dimensionByName = db.prepare(
    'SELECT id, name, created_at, updated_at FROM dimensions WHERE user_id = ? AND name = ?',
  );
  const dimensionIdOwner = db.prepare(
    'SELECT id FROM dimensions WHERE id = ? AND user_id = ?',
  );
  const insertDimension = db.prepare(
    `INSERT INTO dimensions (id, user_id, name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const renameDimensionRow = db.prepare(
    'UPDATE dimensions SET name = ?, updated_at = ? WHERE id = ? AND user_id = ?',
  );
  const deleteDimensionRow = db.prepare(
    'DELETE FROM dimensions WHERE id = ? AND user_id = ?',
  );

  const anchorSelect = `
    SELECT a.id, a.user_id, a.reflection_id, a.current_version_no,
           a.created_at, a.updated_at, a.status, a.status_changed_at, v.body,
           a.archived_at,
           r.body AS reflection_body,
           r.created_at AS reflection_created_at,
           r.updated_at AS reflection_updated_at,
           r.archived_at AS reflection_archived_at
      FROM anchors a
      JOIN anchor_versions v
        ON v.anchor_id = a.id
       AND v.version_no = a.current_version_no
       AND v.user_id = a.user_id
      LEFT JOIN reflections r
        ON r.id = a.reflection_id
       AND r.user_id = a.user_id`;
  const anchorRows = db.prepare(
    `${anchorSelect}
      WHERE a.user_id = ? AND a.archived_at IS NULL
      ORDER BY a.created_at DESC, a.id DESC`,
  );
  const anchorRowsArchived = db.prepare(
    `${anchorSelect}
      WHERE a.user_id = ? AND a.archived_at IS NOT NULL
      ORDER BY a.created_at DESC, a.id DESC`,
  );
  const anchorRowsByReflection = db.prepare(
    `${anchorSelect}
      WHERE a.user_id = ? AND a.reflection_id = ? AND a.archived_at IS NULL
      ORDER BY a.created_at DESC, a.id DESC`,
  );
  const anchorRowsByReflectionArchived = db.prepare(
    `${anchorSelect}
      WHERE a.user_id = ? AND a.reflection_id = ? AND a.archived_at IS NOT NULL
      ORDER BY a.created_at DESC, a.id DESC`,
  );
  const anchorById = db.prepare(`${anchorSelect} WHERE a.id = ? AND a.user_id = ?`);
  const anchorVersionsFor = db.prepare(
    `SELECT version_no, user_id, body, created_at
       FROM anchor_versions
      WHERE anchor_id = ? AND user_id = ?
      ORDER BY version_no DESC`,
  );
  const anchorCountForReflection = db.prepare(
    `SELECT COUNT(*) AS n FROM anchors
      WHERE reflection_id = ? AND user_id = ? AND archived_at IS NULL`,
  );
  const allAnchorCountForReflection = db.prepare(
    'SELECT COUNT(*) AS n FROM anchors WHERE reflection_id = ? AND user_id = ?',
  );
  const anchorStatusCountsForReflection = db.prepare(
    `SELECT status, COUNT(*) AS n
       FROM anchors
      WHERE reflection_id = ? AND user_id = ? AND archived_at IS NULL
      GROUP BY status`,
  );
  const anchorOwnerById = db.prepare(
    'SELECT reflection_id FROM anchors WHERE id = ? AND user_id = ?',
  );
  const setAnchorReflection = db.prepare(
    `UPDATE anchors SET reflection_id = ?
      WHERE id = ? AND user_id = ? AND reflection_id IS ?`,
  );
  const insertAnchor = db.prepare(
    `INSERT INTO anchors
       (id, user_id, reflection_id, current_version_no, created_at, updated_at)
     VALUES (?, ?, ?, 1, ?, ?)`,
  );
  const insertAnchorVersion = db.prepare(
    `INSERT INTO anchor_versions (anchor_id, version_no, user_id, body, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const moveAnchorVersion = db.prepare(
    `UPDATE anchors SET current_version_no = ?, updated_at = ?
      WHERE id = ? AND user_id = ? AND current_version_no = ?`,
  );
  const moveAnchorStatus = db.prepare(
    `UPDATE anchors SET status = ?, status_changed_at = ?
      WHERE id = ? AND user_id = ? AND status = ?`,
  );
  const setAnchorArchived = db.prepare(
    'UPDATE anchors SET archived_at = ? WHERE id = ? AND user_id = ?',
  );
  const deleteAnchorRow = db.prepare(
    'DELETE FROM anchors WHERE id = ? AND user_id = ?',
  );

  // FTS candidates are only leads: search() joins each one back to the
  // current source row and verifies its exact current body before returning.
  const searchIndexRows = db.prepare(
    `SELECT body, user_id, kind, source_id
       FROM reflection_search
      WHERE reflection_search MATCH ? AND user_id = ?`,
  );
  const searchReflectionSubstring = db.prepare(
    `SELECT id, user_id, body, created_at, updated_at, archived_at
       FROM reflections
      WHERE user_id = ? AND archived_at IS NULL AND body LIKE ? ESCAPE '!'`,
  );
  const searchAnchorSubstring = db.prepare(
    `${anchorSelect}
      WHERE a.user_id = ? AND a.archived_at IS NULL AND v.body LIKE ? ESCAPE '!'`,
  );

  // P4 reads only current rows. Creation-based figures use created_at; the
  // recent-status-change figure uses the last manual status_changed_at.
  // There is no status event log and these queries never claim historical totals.
  const overviewReflectionCount = db.prepare(
    `SELECT COUNT(*) AS n
       FROM reflections
      WHERE user_id = ? AND archived_at IS NULL
        AND (? IS NULL OR created_at >= ?)`,
  );
  const overviewAnchorTotals = db.prepare(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN reflection_id IS NULL THEN 1 ELSE 0 END), 0) AS unbound
       FROM anchors
      WHERE user_id = ? AND archived_at IS NULL
        AND (? IS NULL OR created_at >= ?)`,
  );
  const overviewAnchorStatuses = db.prepare(
    `SELECT status, COUNT(*) AS n
       FROM anchors
      WHERE user_id = ? AND archived_at IS NULL
        AND (? IS NULL OR created_at >= ?)
      GROUP BY status`,
  );
  const overviewStatusChangedCount = db.prepare(
    `SELECT COUNT(*) AS n
       FROM anchors
      WHERE user_id = ? AND archived_at IS NULL
        AND status_changed_at IS NOT NULL
        AND (? IS NULL OR status_changed_at >= ?)`,
  );
  const overviewArchivedTotals = db.prepare(
    `SELECT
       (SELECT COUNT(*) FROM reflections
         WHERE user_id = ? AND archived_at IS NOT NULL) AS reflections,
       (SELECT COUNT(*) FROM anchors
         WHERE user_id = ? AND archived_at IS NOT NULL) AS anchors`,
  );

  function nowIso() {
    return new Date().toISOString();
  }

  function nextAnchorTime(previous) {
    const previousTime = Date.parse(previous);
    const currentTime = Date.now();
    const next = Number.isFinite(previousTime) && currentTime <= previousTime
      ? previousTime + 1
      : currentTime;
    return new Date(next).toISOString();
  }

  function dimensionView(row) {
    return {
      id: row.id,
      name: row.name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      reflectionCount: Number(row.reflection_count ?? 0),
    };
  }

  function reflectionView(row) {
    const anchorStatusCounts = {};
    for (const item of anchorStatusCountsForReflection.all(row.id, row.user_id)) {
      anchorStatusCounts[item.status] = Number(item.n);
    }
    return {
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      archivedAt: row.archived_at ?? null,
      anchorCount: Number(anchorCountForReflection.get(row.id, row.user_id).n),
      anchorStatusCounts,
      dimensions: reflectionDimensions.all(row.id, row.user_id).map((tag) => ({
        id: tag.id,
        name: tag.name,
      })),
    };
  }

  function anchorView(row) {
    return {
      id: row.id,
      reflectionId: row.reflection_id ?? null,
      body: row.body,
      versionNo: Number(row.current_version_no),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      status: row.status,
      statusChangedAt: row.status_changed_at ?? null,
      archivedAt: row.archived_at ?? null,
      sourceArchived: Boolean(row.reflection_id && row.reflection_archived_at),
      reflection: row.reflection_id
        ? {
            id: row.reflection_id,
            body: row.reflection_body,
            createdAt: row.reflection_created_at,
            updatedAt: row.reflection_updated_at,
            archivedAt: row.reflection_archived_at ?? null,
          }
        : null,
    };
  }

  function historyView(row, currentVersionNo) {
    return {
      versionNo: Number(row.version_no),
      body: row.body,
      createdAt: row.created_at,
      current: Number(row.version_no) === Number(currentVersionNo),
    };
  }

  function requireReflection(userId, id) {
    const row = reflectionById.get(id, userId);
    if (!row) problem(404, 'REFLECTION_NOT_FOUND', '这条耳语不存在，或不属于当前账号。');
    return row;
  }

  function requireDimension(userId, id) {
    const row = dimensionIdOwner.get(id, userId);
    if (!row) problem(404, 'DIMENSION_NOT_FOUND', '这个维度不存在，或不属于当前账号。');
    return row;
  }

  function requireAnchor(userId, id) {
    const row = anchorById.get(id, userId);
    if (!row) problem(404, 'ANCHOR_NOT_FOUND', '这条锚点不存在，或不属于当前账号。');
    return row;
  }

  /**
   * Resolve an explicit choice of existing ids plus user-entered new names.
   * Existing ids are checked for ownership before any new name is inserted.
   * Nothing is generated: a new label exists only because it appeared in names.
   */
  function resolveDimensions(userId, ids, names, now) {
    const selected = new Set();
    for (const id of ids) {
      requireDimension(userId, id);
      selected.add(id);
    }
    for (const name of names) {
      let row = dimensionByName.get(userId, name);
      if (!row) {
        row = {
          id: crypto.randomUUID(),
          name,
          created_at: now,
          updated_at: now,
        };
        insertDimension.run(row.id, userId, row.name, now, now);
      }
      selected.add(row.id);
    }
    if (selected.size > MAX_REFLECTION_LINKS) {
      problem(
        400,
        'REFLECTION_DIMENSIONS_TOO_MANY',
        `一条耳语最多关联 ${MAX_REFLECTION_LINKS} 个维度。`,
      );
    }
    return [...selected];
  }

  function replaceReflectionDimensions(userId, reflectionId, dimensionIds) {
    clearReflectionDimensions.run(reflectionId, userId);
    for (const dimensionId of dimensionIds) {
      insertReflectionDimension.run(reflectionId, dimensionId, userId);
    }
  }

  /**
   * Apply ownership changes inside the caller's reflection transaction.
   * Rebind/unbind never writes a version, a status time, or updated_at:
   * those fields describe the anchor's own content, not its attachment.
   */
  function applyAnchorChanges(userId, reflectionId, changes, now) {
    if (!changes) return;
    for (const item of changes.create) {
      const id = crypto.randomUUID();
      insertAnchor.run(id, userId, reflectionId, now, now);
      insertAnchorVersion.run(id, 1, userId, item.body, now);
    }
    for (const item of changes.bind) {
      const owner = anchorOwnerById.get(item.id, userId);
      if (!owner) {
        problem(404, 'ANCHOR_NOT_FOUND', '这条锚点不存在，或不属于当前账号。');
      }
      if (owner.reflection_id !== item.fromReflectionId || owner.reflection_id === reflectionId) {
        problem(
          409,
          'ANCHOR_BINDING_CONFLICT',
          '这条锚点的归属刚刚发生变化，没有换绑。请关闭后重新打开耳语，确认最新归属再保存。',
        );
      }
      const moved = setAnchorReflection.run(
        reflectionId,
        item.id,
        userId,
        item.fromReflectionId,
      );
      if (Number(moved.changes) !== 1) {
        problem(
          409,
          'ANCHOR_BINDING_CONFLICT',
          '这条锚点的归属刚刚发生变化，没有换绑。请关闭后重新打开耳语，确认最新归属再保存。',
        );
      }
    }
    for (const id of changes.unbind) {
      const owner = anchorOwnerById.get(id, userId);
      if (!owner) {
        problem(404, 'ANCHOR_NOT_FOUND', '这条锚点不存在，或不属于当前账号。');
      }
      if (owner.reflection_id !== reflectionId) {
        problem(
          409,
          'ANCHOR_BINDING_CONFLICT',
          '这条锚点已不属于当前耳语，没有移出。请关闭后重新打开耳语，确认最新归属再保存。',
        );
      }
      const removed = setAnchorReflection.run(null, id, userId, reflectionId);
      if (Number(removed.changes) !== 1) {
        problem(
          409,
          'ANCHOR_BINDING_CONFLICT',
          '这条锚点已不属于当前耳语，没有移出。请关闭后重新打开耳语，确认最新归属再保存。',
        );
      }
    }
  }

  function listReflections(userId, dimensionId, archived = false) {
    if (dimensionId === undefined) {
      return (archived ? reflectionRowsArchived : reflectionRows)
        .all(userId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
        .map(reflectionView);
    }
    if (typeof dimensionId !== 'string' || !dimensionId.trim() || dimensionId.length > 100) {
      problem(400, 'FILTER_INVALID', '筛选维度的格式不正确。');
    }
    requireDimension(userId, dimensionId);
    return db
      .prepare(
        `SELECT r.id, r.user_id, r.body, r.created_at, r.updated_at, r.archived_at
           FROM reflections r
          WHERE r.user_id = ?
            AND r.archived_at IS ${archived ? 'NOT NULL' : 'NULL'}
            AND EXISTS (
              SELECT 1 FROM reflection_dimensions rd
               WHERE rd.reflection_id = r.id
                 AND rd.dimension_id = ?
                 AND rd.user_id = r.user_id
            )
          ORDER BY r.created_at DESC, r.id DESC`,
      )
      .all(userId, dimensionId)
      .map(reflectionView);
  }

  function createReflection(userId, body) {
    onlyFields(body, ['body', 'dimensionIds', 'newDimensionNames', 'anchorChanges']);
    const text = normalizeBody(body.body);
    const dimensionIds = normalizeDimensionIds(body.dimensionIds);
    const newNames = normalizeNewNames(body.newDimensionNames);
    const anchorChanges = normalizeAnchorChanges(body.anchorChanges);
    return transaction(db, () => {
      const now = nowIso();
      const id = crypto.randomUUID();
      const selected = resolveDimensions(userId, dimensionIds, newNames, now);
      insertReflection.run(id, userId, text, now, now);
      replaceReflectionDimensions(userId, id, selected);
      applyAnchorChanges(userId, id, anchorChanges, now);
      return reflectionView(requireReflection(userId, id));
    });
  }

  function createAnchor(userId, reflectionId, rawBody) {
    if (reflectionId !== null) requireReflection(userId, reflectionId);
    const body = inputBody(rawBody);
    onlyFields(body, ['body']);
    const text = normalizeAnchorBody(body.body);
    return transaction(db, () => {
      if (reflectionId !== null) requireReflection(userId, reflectionId);
      const now = nowIso();
      const id = crypto.randomUUID();
      insertAnchor.run(id, userId, reflectionId, now, now);
      insertAnchorVersion.run(id, 1, userId, text, now);
      return anchorView(requireAnchor(userId, id));
    });
  }

  function anchorBindingInput(value) {
    if (value === null) return null;
    if (typeof value !== 'string' || !value.trim() || value.length > 100) {
      problem(400, 'ANCHOR_CHANGE_INVALID', '锚点归属格式不正确。');
    }
    return value.trim();
  }

  function updateAnchor(userId, id, rawBody) {
    const current = requireAnchor(userId, id);
    const raw = inputBody(rawBody);
    onlyFields(raw, ['body', 'reflectionId', 'fromReflectionId']);
    const hasBody = Object.prototype.hasOwnProperty.call(raw, 'body');
    const hasBinding = Object.prototype.hasOwnProperty.call(raw, 'reflectionId');
    const hasFrom = Object.prototype.hasOwnProperty.call(raw, 'fromReflectionId');
    if (!hasBody && !hasBinding) {
      // Preserve the P3 error code for an empty PATCH while allowing the P3.5
      // binding-only form (reflectionId + fromReflectionId).
      problem(400, 'ANCHOR_BODY_INVALID', '没有可保存的修改。');
    }
    if (hasBinding !== hasFrom) {
      problem(400, 'ANCHOR_CHANGE_INVALID', '换绑或移出时必须同时提供原归属。');
    }
    const text = hasBody ? normalizeAnchorBody(raw.body) : null;
    const expectedReflectionId = hasFrom ? anchorBindingInput(raw.fromReflectionId) : undefined;
    const nextReflectionId = hasBinding ? anchorBindingInput(raw.reflectionId) : undefined;
    if (hasBinding && nextReflectionId !== null) {
      requireReflection(userId, nextReflectionId);
    }
    if (!hasBinding && text === current.body) {
      problem(400, 'ANCHOR_UNCHANGED', '锚点正文没有变化，没有生成新版本。');
    }
    return transaction(db, () => {
      const fresh = requireAnchor(userId, id);
      if (hasBinding && fresh.reflection_id !== expectedReflectionId) {
        problem(409, 'ANCHOR_BINDING_CONFLICT', '这条锚点的归属刚刚发生变化，没有换绑。请关闭后重新打开，确认最新归属再保存。');
      }
      const bindingChanged = hasBinding && nextReflectionId !== fresh.reflection_id;
      if (bindingChanged) {
        const moved = setAnchorReflection.run(
          nextReflectionId,
          id,
          userId,
          fresh.reflection_id,
        );
        if (Number(moved.changes) !== 1) {
          problem(409, 'ANCHOR_BINDING_CONFLICT', '这条锚点的归属刚刚发生变化，没有换绑。请关闭后重新打开，确认最新归属再保存。');
        }
      }
      if (text === fresh.body && bindingChanged) return anchorView(requireAnchor(userId, id));
      if (text === fresh.body) {
        problem(400, 'ANCHOR_UNCHANGED', '锚点正文没有变化，没有生成新版本。');
      }
      if (text !== null) {
        const nextVersion = Number(fresh.current_version_no) + 1;
        const now = nextAnchorTime(fresh.updated_at);
        insertAnchorVersion.run(id, nextVersion, userId, text, now);
        const changed = moveAnchorVersion.run(
          nextVersion,
          now,
          id,
          userId,
          fresh.current_version_no,
        );
        if (Number(changed.changes) !== 1) {
          problem(409, 'ANCHOR_VERSION_CONFLICT', '锚点刚刚被修改，请重新读取后再编辑。');
        }
      }
      return anchorView(requireAnchor(userId, id));
    });
  }

  function updateAnchorStatus(userId, id, rawBody) {
    const current = requireAnchor(userId, id);
    const body = inputBody(rawBody);
    onlyFields(body, ['status']);
    const status = normalizeAnchorStatus(body.status);
    if (status === current.status) return anchorView(current);
    return transaction(db, () => {
      const fresh = requireAnchor(userId, id);
      if (status === fresh.status) return anchorView(fresh);
      const changedAt = nextAnchorTime(fresh.status_changed_at ?? fresh.created_at);
      const changed = moveAnchorStatus.run(status, changedAt, id, userId, fresh.status);
      if (Number(changed.changes) !== 1) {
        problem(409, 'ANCHOR_STATUS_CONFLICT', '锚点状态刚刚发生变化，请重新读取后再修改。');
      }
      return anchorView(requireAnchor(userId, id));
    });
  }

  function listAnchors(userId, reflectionId, archived = false) {
    if (reflectionId === undefined) {
      return (archived ? anchorRowsArchived : anchorRows).all(userId).map(anchorView);
    }
    if (typeof reflectionId !== 'string' || !reflectionId.trim() || reflectionId.length > 100) {
      problem(400, 'FILTER_INVALID', '筛选耳语的格式不正确。');
    }
    requireReflection(userId, reflectionId);
    return (archived ? anchorRowsByReflectionArchived : anchorRowsByReflection)
      .all(userId, reflectionId)
      .map(anchorView);
  }

  function deleteReflection(userId, id) {
    return transaction(db, () => {
      requireReflection(userId, id);
      const bound = Number(allAnchorCountForReflection.get(id, userId).n);
      if (bound > 0) {
        problem(
          409,
          'REFLECTION_HAS_ANCHORS',
          `这条耳语还绑定着 ${bound} 条锚点。请先处理这些锚点，再删除耳语；系统不会自动删除它们。`,
        );
      }
      deleteReflectionRow.run(id, userId);
      return { deleted: true, id };
    });
  }

  function updateReflectionArchived(userId, id, rawBody) {
    const body = inputBody(rawBody);
    onlyFields(body, ['archived']);
    if (typeof body.archived !== 'boolean') {
      problem(400, 'ARCHIVE_STATE_INVALID', '归档状态必须是“归档”或“恢复”。');
    }
    return transaction(db, () => {
      const fresh = requireReflection(userId, id);
      if (Boolean(fresh.archived_at) === body.archived) return reflectionView(fresh);
      setReflectionArchived.run(body.archived ? nowIso() : null, id, userId);
      return reflectionView(requireReflection(userId, id));
    });
  }

  function updateAnchorArchived(userId, id, rawBody) {
    const body = inputBody(rawBody);
    onlyFields(body, ['archived']);
    if (typeof body.archived !== 'boolean') {
      problem(400, 'ARCHIVE_STATE_INVALID', '归档状态必须是“归档”或“恢复”。');
    }
    return transaction(db, () => {
      const fresh = requireAnchor(userId, id);
      if (Boolean(fresh.archived_at) === body.archived) return anchorView(fresh);
      setAnchorArchived.run(body.archived ? nowIso() : null, id, userId);
      return anchorView(requireAnchor(userId, id));
    });
  }

  function updateReflection(userId, id, body) {
    onlyFields(body, ['body', 'dimensionIds', 'newDimensionNames', 'anchorChanges']);
    const hasBody = Object.prototype.hasOwnProperty.call(body, 'body');
    const hasIds = Object.prototype.hasOwnProperty.call(body, 'dimensionIds');
    const hasNewNames = Object.prototype.hasOwnProperty.call(body, 'newDimensionNames');
    const anchorChanges = normalizeAnchorChanges(body.anchorChanges);
    const hasAnchorChanges = anchorChanges !== null
      && anchorChanges.create.length + anchorChanges.bind.length + anchorChanges.unbind.length > 0;
    if (!hasBody && !hasIds && !hasNewNames && !hasAnchorChanges) {
      problem(400, 'REFLECTION_UPDATE_EMPTY', '请至少修改正文或维度中的一项。');
    }
    const text = hasBody ? normalizeBody(body.body) : null;
    const dimensionIds = normalizeDimensionIds(body.dimensionIds);
    const newNames = normalizeNewNames(body.newDimensionNames);
    return transaction(db, () => {
      const row = requireReflection(userId, id);
      const now = nowIso();
      const nextBody = hasBody ? text : row.body;
      updateReflectionBody.run(nextBody, now, id, userId);
      if (hasIds || hasNewNames) {
        const selected = resolveDimensions(userId, dimensionIds, newNames, now);
        replaceReflectionDimensions(userId, id, selected);
      }
      applyAnchorChanges(userId, id, anchorChanges, now);
      return reflectionView(requireReflection(userId, id));
    });
  }

  function searchResults(userId, rawQuery) {
    const query = normalizeSearchQuery(rawQuery);
    if (!query) return { query: '', results: [] };
    const results = [];
    const seen = new Set();
    const addReflection = (row) => {
      if (!row || row.user_id !== userId || row.archived_at) return;
      const key = `reflection:${row.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      results.push({
        kind: 'reflection',
        id: row.id,
        snippet: searchExcerpt(row.body, query),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
    };
    const addAnchor = (row) => {
      if (!row || row.user_id !== userId || row.archived_at) return;
      const key = `anchor:${row.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      results.push({
        kind: 'anchor',
        id: row.id,
        snippet: searchExcerpt(row.body, query),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        reflectionId: row.reflection_id,
        versionNo: Number(row.current_version_no),
        status: row.status,
        statusChangedAt: row.status_changed_at ?? null,
        sourceArchived: Boolean(row.reflection_id && row.reflection_archived_at),
      });
    };
    const collectSubstring = () => {
      const pattern = `%${escapeLike(query)}%`;
      for (const row of searchReflectionSubstring.all(userId, pattern)) addReflection(row);
      for (const row of searchAnchorSubstring.all(userId, pattern)) addAnchor(row);
    };

    if ([...query].length < 3) {
      collectSubstring();
    } else {
      // A quoted FTS phrase treats every user character literally. For a
      // tokenizer edge case, the plain substring query still honors that rule.
      const phrase = `"${query.replaceAll('"', '""')}"`;
      let candidates = null;
      try {
        candidates = searchIndexRows.all(phrase, userId);
      } catch (error) {
        collectSubstring();
      }
      if (candidates) {
        for (const candidate of candidates) {
          if (candidate.user_id !== userId) continue;
          if (candidate.kind === 'reflection') {
            const current = reflectionById.get(candidate.source_id, userId);
            if (current && current.body === candidate.body) addReflection(current);
          } else if (candidate.kind === 'anchor') {
            const current = anchorById.get(candidate.source_id, userId);
            if (current && current.body === candidate.body) addAnchor(current);
          }
        }
      }
    }
    results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)
      || (a.kind === b.kind ? 0 : (a.kind === 'reflection' ? -1 : 1))
      || a.id.localeCompare(b.id));
    return { query, results };
  }

  function overview(userId, rawRange) {
    const range = normalizeOverviewRange(rawRange);
    const days = OVERVIEW_RANGES[range];
    const since = days === null
      ? null
      : new Date(Date.now() - days * 86_400_000).toISOString();
    const reflections = Number(overviewReflectionCount.get(userId, since, since).n);
    const anchorTotals = overviewAnchorTotals.get(userId, since, since);
    const anchors = Number(anchorTotals.total);
    const statuses = Object.fromEntries(ANCHOR_STATUSES.map((status) => [status, 0]));
    for (const row of overviewAnchorStatuses.all(userId, since, since)) {
      if (Object.hasOwn(statuses, row.status)) statuses[row.status] = Number(row.n);
    }
    const archivedTotals = overviewArchivedTotals.get(userId, userId);
    return {
      range,
      since,
      current: {
        reflections,
        anchors,
        unboundAnchors: Number(anchorTotals.unbound),
        statuses,
      },
      period: {
        newReflections: reflections,
        newAnchors: anchors,
        statusChangedAnchors: Number(overviewStatusChangedCount.get(userId, since, since).n),
      },
      archived: {
        reflections: Number(archivedTotals.reflections),
        anchors: Number(archivedTotals.anchors),
      },
    };
  }

  function tracking(userId, rawRange) {
    const range = normalizeOverviewRange(rawRange);
    const days = OVERVIEW_RANGES[range];
    const since = days === null
      ? null
      : new Date(Date.now() - days * 86_400_000).toISOString();
    const anchors = listAnchors(userId, undefined, false);
    const statuses = Object.fromEntries(ANCHOR_STATUSES.map((status) => [status, 0]));
    for (const anchor of anchors) {
      if (Object.hasOwn(statuses, anchor.status)) statuses[anchor.status] += 1;
    }
    const statusChangedInRange = anchors.filter((anchor) => (
      anchor.statusChangedAt !== null
      && (since === null || anchor.statusChangedAt >= since)
    )).length;
    return {
      range,
      since,
      summary: {
        activeAnchors: anchors.length,
        statuses,
        statusChangedInRange,
      },
      anchors,
    };
  }

  function createDimension(userId, body) {
    onlyFields(body, ['name']);
    const name = normalizeName(body.name);
    if (dimensionByName.get(userId, name)) {
      problem(409, 'DIMENSION_EXISTS', '已有同名维度。');
    }
    const now = nowIso();
    const id = crypto.randomUUID();
    insertDimension.run(id, userId, name, now, now);
    return dimensionView(dimensionById.get(id, userId));
  }

  function renameDimension(userId, id, body) {
    onlyFields(body, ['name']);
    const name = normalizeName(body.name);
    const row = requireDimension(userId, id);
    const duplicate = dimensionByName.get(userId, name);
    if (duplicate && duplicate.id !== row.id) {
      problem(409, 'DIMENSION_EXISTS', '已有同名维度。');
    }
    renameDimensionRow.run(name, nowIso(), id, userId);
    return dimensionView(dimensionById.get(id, userId));
  }

  function route(method, path, handler) {
    router[method](path, async (request, reply) => {
      if (disposed) problem(404, 'NOT_FOUND', '耳语模块当前未启用。');
      try {
        return await handler(request, reply);
      } catch (error) {
        if (error instanceof ReflectionProblem) {
          return reply.code(error.status).send({
            error: { code: error.code, message: error.message },
          });
        }
        throw error;
      }
    });
  }

  route('get', '/reflections', async (request) => {
    const query = isRecord(request.query) ? request.query : {};
    return {
      reflections: listReflections(
        request.cadence.user.id,
        query.dimensionId,
        normalizeArchivedFilter(query.archived),
      ),
    };
  });

  route('get', '/search', async (request) => {
    const query = isRecord(request.query) ? request.query : {};
    return searchResults(request.cadence.user.id, query.q);
  });

  route('get', '/overview', async (request) => {
    const query = isRecord(request.query) ? request.query : {};
    return overview(request.cadence.user.id, query.range);
  });

  route('get', '/tracking', async (request) => {
    const query = isRecord(request.query) ? request.query : {};
    return tracking(request.cadence.user.id, query.range);
  });

  route('get', '/reflections/:id', async (request) => ({
    reflection: reflectionView(requireReflection(request.cadence.user.id, request.params.id)),
  }));

  route('post', '/reflections', async (request, reply) => {
    const body = inputBody(request.body);
    const reflection = createReflection(request.cadence.user.id, body);
    return reply.code(201).send({ reflection });
  });

  route('patch', '/reflections/:id', async (request) => ({
    reflection: updateReflection(
      request.cadence.user.id,
      request.params.id,
      inputBody(request.body),
    ),
  }));

  route('delete', '/reflections/:id', async (request) => deleteReflection(
    request.cadence.user.id,
    request.params.id,
  ));

  route('patch', '/reflections/:id/archive', async (request) => ({
    reflection: updateReflectionArchived(
      request.cadence.user.id,
      request.params.id,
      request.body,
    ),
  }));

  route('get', '/dimensions', async (request) => ({
    dimensions: dimensionRows.all(request.cadence.user.id).map(dimensionView),
  }));

  route('post', '/dimensions', async (request, reply) => {
    const body = inputBody(request.body);
    const dimension = createDimension(request.cadence.user.id, body);
    return reply.code(201).send({ dimension });
  });

  route('patch', '/dimensions/:id', async (request) => ({
    dimension: renameDimension(
      request.cadence.user.id,
      request.params.id,
      inputBody(request.body),
    ),
  }));

  route('delete', '/dimensions/:id', async (request) => {
    const result = deleteDimensionRow.run(request.params.id, request.cadence.user.id);
    if (Number(result.changes) === 0) {
      problem(404, 'DIMENSION_NOT_FOUND', '这个维度不存在，或不属于当前账号。');
    }
    return { deleted: true, id: request.params.id };
  });

  route('get', '/anchors', async (request) => {
    const query = isRecord(request.query) ? request.query : {};
    return {
      anchors: listAnchors(
        request.cadence.user.id,
        query.reflectionId,
        normalizeArchivedFilter(query.archived),
      ),
    };
  });

  route('post', '/anchors', async (request, reply) => {
    const input = inputBody(request.body);
    onlyFields(input, ['body', 'reflectionId']);
    const reflectionId = input.reflectionId === undefined || input.reflectionId === null
      ? null
      : anchorBindingInput(input.reflectionId);
    const anchor = createAnchor(
      request.cadence.user.id,
      reflectionId,
      { body: input.body },
    );
    return reply.code(201).send({ anchor });
  });

  route('post', '/reflections/:id/anchors', async (request, reply) => {
    const anchor = createAnchor(
      request.cadence.user.id,
      request.params.id,
      request.body,
    );
    return reply.code(201).send({ anchor });
  });

  route('get', '/anchors/:id', async (request) => {
    const userId = request.cadence.user.id;
    const anchor = anchorView(requireAnchor(userId, request.params.id));
    return {
      anchor,
      versions: anchorVersionsFor.all(anchor.id, userId)
        .map((row) => historyView(row, anchor.versionNo)),
    };
  });

  route('patch', '/anchors/:id', async (request) => ({
    anchor: updateAnchor(
      request.cadence.user.id,
      request.params.id,
      request.body,
    ),
  }));

  route('patch', '/anchors/:id/status', async (request) => ({
    anchor: updateAnchorStatus(
      request.cadence.user.id,
      request.params.id,
      request.body,
    ),
  }));

  route('patch', '/anchors/:id/archive', async (request) => ({
    anchor: updateAnchorArchived(
      request.cadence.user.id,
      request.params.id,
      request.body,
    ),
  }));

  route('delete', '/anchors/:id', async (request) => {
    const result = deleteAnchorRow.run(request.params.id, request.cadence.user.id);
    if (Number(result.changes) === 0) {
      problem(404, 'ANCHOR_NOT_FOUND', '这条锚点不存在，或不属于当前账号。');
    }
    return { deleted: true, id: request.params.id };
  });

  logger.debug('reflection routes registered.');
  return () => {
    disposed = true;
  };
}
