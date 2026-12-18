import crypto from 'node:crypto';

const MAX_BODY_CHARS = 10_000;
const MAX_NAME_CHARS = 40;
const MAX_REFLECTION_LINKS = 32;
const MAX_NEW_NAMES = 32;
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
      `反思正文不能为空，且最多 ${MAX_BODY_CHARS} 个字符。`,
    );
  }
  // Store what the user wrote, including line breaks and leading indentation.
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
    `SELECT id, user_id, body, created_at, updated_at
       FROM reflections
      WHERE user_id = ?`,
  );
  const reflectionById = db.prepare(
    `SELECT id, user_id, body, created_at, updated_at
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
            COUNT(rd.reflection_id) AS reflection_count
       FROM dimensions d
       LEFT JOIN reflection_dimensions rd
         ON rd.dimension_id = d.id AND rd.user_id = d.user_id
      WHERE d.user_id = ?
      GROUP BY d.id
      ORDER BY d.name COLLATE NOCASE, d.id`,
  );
  const dimensionById = db.prepare(
    `SELECT d.id, d.name, d.created_at, d.updated_at,
            (SELECT COUNT(*) FROM reflection_dimensions rd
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

  function nowIso() {
    return new Date().toISOString();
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
    return {
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      dimensions: reflectionDimensions.all(row.id, row.user_id).map((tag) => ({
        id: tag.id,
        name: tag.name,
      })),
    };
  }

  function requireReflection(userId, id) {
    const row = reflectionById.get(id, userId);
    if (!row) problem(404, 'REFLECTION_NOT_FOUND', '这条反思不存在，或不属于当前账号。');
    return row;
  }

  function requireDimension(userId, id) {
    const row = dimensionIdOwner.get(id, userId);
    if (!row) problem(404, 'DIMENSION_NOT_FOUND', '这个维度不存在，或不属于当前账号。');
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
        `一条反思最多关联 ${MAX_REFLECTION_LINKS} 个维度。`,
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

  function listReflections(userId, dimensionId) {
    if (dimensionId === undefined) {
      return reflectionRows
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
        `SELECT r.id, r.user_id, r.body, r.created_at, r.updated_at
           FROM reflections r
          WHERE r.user_id = ?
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
    onlyFields(body, ['body', 'dimensionIds', 'newDimensionNames']);
    const text = normalizeBody(body.body);
    const dimensionIds = normalizeDimensionIds(body.dimensionIds);
    const newNames = normalizeNewNames(body.newDimensionNames);
    return transaction(db, () => {
      const now = nowIso();
      const id = crypto.randomUUID();
      const selected = resolveDimensions(userId, dimensionIds, newNames, now);
      insertReflection.run(id, userId, text, now, now);
      replaceReflectionDimensions(userId, id, selected);
      return reflectionView(requireReflection(userId, id));
    });
  }

  function updateReflection(userId, id, body) {
    onlyFields(body, ['body', 'dimensionIds', 'newDimensionNames']);
    const hasBody = Object.prototype.hasOwnProperty.call(body, 'body');
    const hasIds = Object.prototype.hasOwnProperty.call(body, 'dimensionIds');
    const hasNewNames = Object.prototype.hasOwnProperty.call(body, 'newDimensionNames');
    if (!hasBody && !hasIds && !hasNewNames) {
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
      return reflectionView(requireReflection(userId, id));
    });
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
      if (disposed) problem(404, 'NOT_FOUND', '反思模块当前未启用。');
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
    return { reflections: listReflections(request.cadence.user.id, query.dimensionId) };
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

  route('delete', '/reflections/:id', async (request) => {
    const userId = request.cadence.user.id;
    const result = deleteReflectionRow.run(request.params.id, userId);
    if (Number(result.changes) === 0) {
      problem(404, 'REFLECTION_NOT_FOUND', '这条反思不存在，或不属于当前账号。');
    }
    return { deleted: true, id: request.params.id };
  });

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

  logger.debug('reflection P1 routes registered.');
  return () => {
    disposed = true;
  };
}
