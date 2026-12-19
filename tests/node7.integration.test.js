import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { startCadenceHost } from '../packages/kernel/src/app.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULE_SOURCE = path.join(ROOT, 'modules', 'reflection');
const PREFIX = '/api/v1/m/reflection';
const PASSWORD = 'node7 P3.5 acceptance passphrase';
const quietLogger = { debug() {}, info() {}, warn() {}, error(...args) { console.error('module error', ...args); } };
const cleanup = new WeakMap();
const delay = (ms = 8) => new Promise((resolve) => setTimeout(resolve, ms));

function tempDir(t, prefix = 'cadence-node7-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  let state = cleanup.get(t);
  if (!state) {
    state = { runtimes: [], dirs: [] };
    cleanup.set(t, state);
    t.after(async () => {
      for (const runtime of state.runtimes) await runtime.close().catch(() => {});
      for (const item of state.dirs) {
        fs.rmSync(item, { recursive: true, force: true, maxRetries: 8, retryDelay: 60 });
      }
    });
  }
  state.dirs.push(dir);
  return dir;
}

async function start(t, dataDir) {
  const runtime = await startCadenceHost({
    dataDir,
    port: 0,
    bcryptCost: 4,
    logger: false,
    moduleLogger: quietLogger,
    moduleDrainTimeoutMs: 1500,
    maintenanceDrainTimeoutMs: 4000,
  });
  cleanup.get(t).runtimes.push(runtime);
  return runtime;
}

async function request(runtime, pathname, options = {}) {
  const headers = { ...(options.headers ?? {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body;
  if (options.raw !== undefined) {
    headers['Content-Type'] = options.contentType ?? 'application/zip';
    body = options.raw;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const response = await fetch(`${runtime.origin}${pathname}`, {
    method: options.method ?? 'GET',
    headers,
    body,
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  const text = bytes.toString('utf8');
  let parsed = null;
  if (text) {
    try { parsed = JSON.parse(text); } catch { parsed = null; }
  }
  return { status: response.status, body: parsed, bytes, text };
}

async function setup(runtime, username) {
  const credential = fs.readFileSync(runtime.setupCredentialPath, 'utf8').trim();
  const response = await request(runtime, '/setup', {
    method: 'POST',
    body: { credential, username, password: PASSWORD },
  });
  assert.equal(response.status, 201, response.text);
  return response.body.token;
}

async function login(runtime, username) {
  const response = await request(runtime, '/api/v1/auth/login', {
    method: 'POST',
    body: { username, password: PASSWORD },
  });
  assert.equal(response.status, 200, response.text);
  return response.body.token;
}

function copyModule(dataDir, source = MODULE_SOURCE) {
  const target = path.join(dataDir, 'modules', 'reflection');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(source, target, { recursive: true });
}

async function api(runtime, token, method, suffix, body) {
  return request(runtime, `${PREFIX}${suffix}`, { method, token, body });
}

function ok(response, status = 200) {
  assert.equal(response.status, status, response.text);
  return response.body;
}

async function enableReflection(runtime, token) {
  const response = await request(runtime, '/api/v1/modules/reflection/enable', {
    method: 'POST',
    token,
  });
  assert.equal(response.status, 200, response.text);
}

async function createReflection(runtime, token, body, extra = {}) {
  return ok(await api(runtime, token, 'POST', '/reflections', { body, ...extra }), 201).reflection;
}

async function editReflection(runtime, token, id, changes) {
  return ok(await api(runtime, token, 'PATCH', `/reflections/${id}`, changes)).reflection;
}

async function listReflections(runtime, token, query = '') {
  return ok(await api(runtime, token, 'GET', `/reflections${query}`)).reflections;
}

async function listAnchors(runtime, token, query = '') {
  return ok(await api(runtime, token, 'GET', `/anchors${query}`)).anchors;
}

async function createAnchor(runtime, token, reflectionId, body) {
  return ok(await api(runtime, token, 'POST', `/reflections/${reflectionId}/anchors`, { body }), 201).anchor;
}

async function editAnchor(runtime, token, id, body) {
  return ok(await api(runtime, token, 'PATCH', `/anchors/${id}`, { body })).anchor;
}

async function changeStatus(runtime, token, id, status) {
  return ok(await api(runtime, token, 'PATCH', `/anchors/${id}/status`, { status })).anchor;
}

async function anchorDetail(runtime, token, id) {
  return ok(await api(runtime, token, 'GET', `/anchors/${id}`));
}

async function search(runtime, token, query) {
  return ok(await api(runtime, token, 'GET', `/search?q=${encodeURIComponent(query)}`));
}

function downgradeReflectionToP3(dataDir) {
  const dbPath = path.join(dataDir, 'modules', 'reflection.db');
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA foreign_keys = OFF');
    const anchorTriggers = db.prepare(
      "SELECT name, sql FROM sqlite_master WHERE type='trigger' AND name IN ('anchor_versions_search_insert', 'anchors_search_current', 'anchors_search_delete') ORDER BY name",
    ).all().map((row) => ({ ...row }));
    assert.equal(anchorTriggers.length, 3, 'the current schema should expose all three anchor search triggers');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec('ALTER TABLE reflections DROP COLUMN archived_at');
      db.exec('DROP TRIGGER IF EXISTS anchor_versions_search_insert');
      db.exec('DROP TRIGGER IF EXISTS anchors_search_current');
      db.exec('DROP TRIGGER IF EXISTS anchors_search_delete');
      db.exec([
        'CREATE TABLE anchors_p3 (',
        'id TEXT PRIMARY KEY,',
        'user_id TEXT NOT NULL,',
        'reflection_id TEXT NOT NULL REFERENCES reflections(id) ON DELETE RESTRICT,',
        'current_version_no INTEGER NOT NULL DEFAULT 1 CHECK (typeof(current_version_no) = \'integer\' AND current_version_no >= 1),',
        'created_at TEXT NOT NULL,',
        'updated_at TEXT NOT NULL,',
        "status TEXT NOT NULL DEFAULT '未验证' CHECK (status IN ('未验证', '验证中', '已确认', '已放弃')),",
        'status_changed_at TEXT,',
        'UNIQUE (id, user_id)',
        ')',
      ].join(' '));
      db.exec([
        'INSERT INTO anchors_p3 (id, user_id, reflection_id, current_version_no, created_at, updated_at, status, status_changed_at)',
        'SELECT id, user_id, reflection_id, current_version_no, created_at, updated_at, status, status_changed_at',
        'FROM anchors',
      ].join(' '));
      db.exec('DROP TABLE anchors');
      db.exec('ALTER TABLE anchors_p3 RENAME TO anchors');
      db.exec('CREATE INDEX anchors_user_created ON anchors (user_id, created_at DESC)');
      db.exec('CREATE INDEX anchors_user_reflection ON anchors (user_id, reflection_id)');
      for (const trigger of anchorTriggers) db.exec(trigger.sql);
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [], 'the simulated P3 database must still be relationally valid');
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } finally {
    db.close();
  }

  const core = new DatabaseSync(path.join(dataDir, 'core.db'));
  try {
    core.exec('BEGIN IMMEDIATE');
    core.prepare("DELETE FROM module_migrations WHERE module_id='reflection' AND version IN (4, 5, 6, 7, 8)").run();
    core.prepare("UPDATE modules SET state='disabled' WHERE id='reflection'").run();
    core.exec('COMMIT');
  } catch (error) {
    try { core.exec('ROLLBACK'); } catch {}
    throw error;
  } finally {
    core.close();
  }
}

test('P3.5 migration + P3 backup: 004/005 upgrades keep all anchor history, status times and search; unbound anchors can be searched and rebound', async (t) => {
  const oldDir = tempDir(t);
  copyModule(oldDir);
  const oldHost = await start(t, oldDir);
  const oldToken = await setup(oldHost, 'P3.5旧备份账号');
  await enableReflection(oldHost, oldToken);

  const oldA = await createReflection(oldHost, oldToken, '旧备份反思甲：山茶开在窗前。\n原文保留。', {
    newDimensionNames: ['旧维度甲', '旧维度乙'],
  });
  await delay();
  const oldB = await createReflection(oldHost, oldToken, '旧备份反思乙：桂花落在书页。', {
    newDimensionNames: ['旧维度乙'],
  });
  await delay();
  const anchorA = await createAnchor(oldHost, oldToken, oldA.id, '旧锚点第一版：青竹只在历史里。');
  await delay();
  await editAnchor(oldHost, oldToken, anchorA.id, '旧锚点第二版：松风曾经是当前版。');
  await delay();
  await changeStatus(oldHost, oldToken, anchorA.id, '验证中');
  await delay();
  await editAnchor(oldHost, oldToken, anchorA.id, '旧锚点第三版：枇杷是当前版。\n第二行保留。');
  await delay();
  // A second status transition leaves the anchor text and version pointer alone.
  await changeStatus(oldHost, oldToken, anchorA.id, '已确认');
  await delay();
  const anchorPlain = await createAnchor(oldHost, oldToken, oldA.id, '旧锚点另一枚：银杏落在台阶上。');
  await delay();
  const anchorB = await createAnchor(oldHost, oldToken, oldB.id, '旧锚点乙：细雨仍在窗外。');

  const expectedReflections = await listReflections(oldHost, oldToken);
  const expectedDimensions = ok(await api(oldHost, oldToken, 'GET', '/dimensions')).dimensions;
  const expectedAnchors = await listAnchors(oldHost, oldToken);
  const expectedDetailA = await anchorDetail(oldHost, oldToken, anchorA.id);
  const expectedDetailPlain = await anchorDetail(oldHost, oldToken, anchorPlain.id);
  const expectedDetailB = await anchorDetail(oldHost, oldToken, anchorB.id);
  const expectedSearch = {};
  for (const word of ['枇杷', '松风', '青竹', '银杏', '山茶']) {
    expectedSearch[word] = await search(oldHost, oldToken, word);
  }

  // Recreate the real P3 disk state: the v1.4.0 module is still installed, but
  // the backup being restored predates 004/005 (and was taken while disabled).
  await oldHost.close();
  downgradeReflectionToP3(oldDir);

  const oldDb = new DatabaseSync(path.join(oldDir, 'modules', 'reflection.db'), { readOnly: true });
  assert.equal(oldDb.prepare('PRAGMA table_info(anchors)').all().find((row) => row.name === 'reflection_id').notnull, 1);
  assert.ok(!oldDb.prepare('PRAGMA table_info(anchors)').all().some((row) => row.name === 'archived_at'));
  assert.ok(!oldDb.prepare('PRAGMA table_info(reflections)').all().some((row) => row.name === 'archived_at'));
  const oldVersionRows = oldDb.prepare('SELECT anchor_id, version_no, user_id, body, created_at FROM anchor_versions ORDER BY anchor_id, version_no').all().map((row) => ({ ...row }));
  assert.equal(oldVersionRows.length, 5);
  oldDb.close();
  const oldCore = new DatabaseSync(path.join(oldDir, 'core.db'), { readOnly: true });
  assert.deepEqual(oldCore.prepare("SELECT version FROM module_migrations WHERE module_id='reflection' ORDER BY version").all().map((row) => row.version), [1, 2, 3]);
  assert.equal(oldCore.prepare("SELECT state FROM modules WHERE id='reflection'").get().state, 'disabled');
  oldCore.close();

  const snapshotHost = await start(t, oldDir);
  const snapshotToken = await login(snapshotHost, 'P3.5旧备份账号');
  const backup = ok(await request(snapshotHost, '/api/v1/backups', { method: 'POST', token: snapshotToken }), 201).backup;
  const downloaded = await request(snapshotHost, `/api/v1/backups/${backup.filename}/download`, { token: snapshotToken });
  assert.equal(downloaded.status, 200, downloaded.text);
  await delay();
  // Enabling after the snapshot applies 004/005 again. These later writes must
  // not leak into the restored snapshot.
  await enableReflection(snapshotHost, snapshotToken);
  await delay();
  await editAnchor(snapshotHost, snapshotToken, anchorPlain.id, '快照之后才写的版本，不应恢复。');
  await snapshotHost.close();

  const targetDir = tempDir(t);
  copyModule(targetDir);
  const target = await start(t, targetDir);
  const temporaryToken = await setup(target, '恢复接收临时账号');
  ok(await request(target, '/api/v1/restore', { method: 'POST', token: temporaryToken, raw: downloaded.bytes }));
  assert.equal((await request(target, '/api/v1/auth/me', { token: temporaryToken })).status, 401);
  const token = await login(target, 'P3.5旧备份账号');
  await enableReflection(target, token);

  assert.deepEqual(await listReflections(target, token), expectedReflections);
  assert.deepEqual(ok(await api(target, token, 'GET', '/dimensions')).dimensions, expectedDimensions);
  assert.deepEqual(await listAnchors(target, token), expectedAnchors);
  assert.deepEqual(await anchorDetail(target, token, anchorA.id), expectedDetailA);
  assert.deepEqual(await anchorDetail(target, token, anchorPlain.id), expectedDetailPlain);
  assert.deepEqual(await anchorDetail(target, token, anchorB.id), expectedDetailB);
  for (const [word, expected] of Object.entries(expectedSearch)) {
    assert.deepEqual(await search(target, token, word), expected, `search results for ${word} survive 004`);
  }

  const coreAfter = new DatabaseSync(path.join(targetDir, 'core.db'), { readOnly: true });
  assert.deepEqual(
    coreAfter.prepare("SELECT version, filename FROM module_migrations WHERE module_id='reflection' ORDER BY version").all().map((row) => ({ ...row })),
    [
      { version: 1, filename: '001_init.sql' },
      { version: 2, filename: '002_anchors.sql' },
      { version: 3, filename: '003_anchor_status_search.sql' },
      { version: 4, filename: '004_anchor_unbound.sql' },
      { version: 5, filename: '005_archive.sql' },
      { version: 6, filename: '006_reading_and_tracking.sql' },
      { version: 7, filename: '007_drop_reading_labels.sql' },
      { version: 8, filename: '008_drop_anchor_status_events.sql' },
    ],
  );
  coreAfter.close();

  const dbPath = path.join(targetDir, 'modules', 'reflection.db');
  const upgraded = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(upgraded.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.deepEqual(upgraded.prepare('PRAGMA foreign_key_check').all(), []);
  const columns = upgraded.prepare('PRAGMA table_info(anchors)').all();
  assert.equal(columns.find((row) => row.name === 'reflection_id').notnull, 0);
  assert.equal(columns.find((row) => row.name === 'status').notnull, 1);
  assert.ok(columns.some((row) => row.name === 'status_changed_at'));
  assert.ok(columns.some((row) => row.name === 'archived_at'));
  assert.ok(upgraded.prepare('PRAGMA table_info(reflections)').all().some((row) => row.name === 'archived_at'));
  const foreignKeys = upgraded.prepare('PRAGMA foreign_key_list(anchors)').all();
  assert.ok(foreignKeys.some((row) => row.from === 'reflection_id' && row.table === 'reflections' && row.on_delete === 'RESTRICT'));
  assert.deepEqual(
    upgraded.prepare('SELECT anchor_id, version_no, user_id, body, created_at FROM anchor_versions ORDER BY anchor_id, version_no').all().map((row) => ({ ...row })),
    oldVersionRows,
    'the anchors rebuild must not cascade-delete or rewrite any version snapshot',
  );
  assert.deepEqual(
    upgraded.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='anchors' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((row) => row.name),
    ['anchors_user_created', 'anchors_user_reflection'],
  );
  assert.deepEqual(
    upgraded.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE '%search%' ORDER BY name").all().map((row) => row.name),
    ['anchor_versions_search_insert', 'anchors_search_current', 'anchors_search_delete', 'reflections_search_delete', 'reflections_search_insert', 'reflections_search_update'],
  );
  upgraded.close();

  const detailBeforeUnbind = await anchorDetail(target, token, anchorA.id);
  const reflectionBeforeUnbind = (await listReflections(target, token)).find((item) => item.id === oldA.id);
  assert.ok(reflectionBeforeUnbind);

  // An anchor-only save must not alter the reflection's original text or tags.
  const afterUnbind = await editReflection(target, token, oldA.id, {
    anchorChanges: { unbind: [anchorA.id] },
  });
  assert.equal(afterUnbind.body, reflectionBeforeUnbind.body);
  assert.equal(afterUnbind.createdAt, reflectionBeforeUnbind.createdAt);
  assert.deepEqual(afterUnbind.dimensions, reflectionBeforeUnbind.dimensions);
  assert.equal(afterUnbind.anchorCount, 1);
  const unbound = await anchorDetail(target, token, anchorA.id);
  assert.equal(unbound.anchor.reflectionId, null);
  assert.equal(unbound.anchor.reflection, null);
  assert.equal(unbound.versions.length, 3);
  assert.deepEqual(unbound.versions, detailBeforeUnbind.versions);
  assert.equal(unbound.anchor.body, detailBeforeUnbind.anchor.body);
  assert.equal(unbound.anchor.versionNo, detailBeforeUnbind.anchor.versionNo);
  assert.equal(unbound.anchor.status, '已确认');
  assert.equal(unbound.anchor.statusChangedAt, detailBeforeUnbind.anchor.statusChangedAt);
  assert.equal(unbound.anchor.updatedAt, detailBeforeUnbind.anchor.updatedAt);
  const stillFound = await search(target, token, '枇杷');
  assert.equal(stillFound.results.length, 1);
  assert.equal(stillFound.results[0].kind, 'anchor');
  assert.equal(stillFound.results[0].id, anchorA.id);
  assert.equal(stillFound.results[0].reflectionId, null);
  assert.equal(stillFound.results[0].versionNo, 3);
  assert.equal(stillFound.results[0].status, '已确认');
  assert.equal(stillFound.results[0].statusChangedAt, detailBeforeUnbind.anchor.statusChangedAt);
  // The old reflection's original text and tags remain searchable/filterable.
  assert.equal((await search(target, token, '山茶')).results[0].id, oldA.id);
  const filteredA = await listReflections(target, token, `?dimensionId=${encodeURIComponent(reflectionBeforeUnbind.dimensions[0].id)}`);
  assert.ok(filteredA.some((item) => item.id === oldA.id));
  assert.ok(filteredA.find((item) => item.id === oldA.id).dimensions.some((tag) => tag.id === reflectionBeforeUnbind.dimensions[0].id));

  // Rebind the unbound anchor to the other reflection. The old owner must not
  // lose versions or timestamps, and the new owner sees it in filters.
  const rebound = await editReflection(target, token, oldB.id, {
    anchorChanges: { bind: [{ id: anchorA.id, fromReflectionId: null }] },
  });
  assert.equal(rebound.anchorCount, 2);
  assert.deepEqual((await listAnchors(target, token, `?reflectionId=${encodeURIComponent(oldB.id)}`)).map((item) => item.id), [anchorB.id, anchorA.id]);
  assert.equal((await listReflections(target, token)).find((item) => item.id === oldA.id).anchorCount, 1);
  const reboundDetail = await anchorDetail(target, token, anchorA.id);
  assert.equal(reboundDetail.anchor.reflectionId, oldB.id);
  assert.equal(reboundDetail.anchor.reflection.body, oldB.body);
  assert.deepEqual(reboundDetail.versions, detailBeforeUnbind.versions);
  assert.equal(reboundDetail.anchor.updatedAt, detailBeforeUnbind.anchor.updatedAt);
  assert.equal(reboundDetail.anchor.statusChangedAt, detailBeforeUnbind.anchor.statusChangedAt);

  const next = await editAnchor(target, token, anchorA.id, '恢复之后第四版：琥珀。');
  assert.equal(next.versionNo, 4);
  assert.equal(next.status, '已确认');
  assert.deepEqual((await search(target, token, '琥珀')).results.map((item) => item.id), [anchorA.id]);
  assert.deepEqual((await search(target, token, '枇杷')).results, []);
  const afterStatus = await changeStatus(target, token, anchorA.id, '已放弃');
  assert.equal(afterStatus.status, '已放弃');
  assert.ok(afterStatus.statusChangedAt);
  assert.deepEqual((await search(target, token, '琥珀')).results.map((item) => item.id), [anchorA.id]);
  assert.equal((await anchorDetail(target, token, anchorA.id)).versions.length, 4);

  const unboundAgain = await editReflection(target, token, oldB.id, {
    anchorChanges: { unbind: [anchorA.id] },
  });
  assert.equal(unboundAgain.anchorCount, 1);
  assert.equal((await anchorDetail(target, token, anchorA.id)).versions.length, 4);
  assert.deepEqual(await search(target, token, '琥珀'), {
    query: '琥珀',
    results: [{
      kind: 'anchor',
      id: anchorA.id,
      snippet: next.body,
      createdAt: next.createdAt,
      updatedAt: next.updatedAt,
      reflectionId: null,
      versionNo: 4,
      status: '已放弃',
      statusChangedAt: afterStatus.statusChangedAt,
      sourceArchived: false,
    }],
  });
  ok(await api(target, token, 'DELETE', `/anchors/${anchorA.id}`));
  assert.deepEqual((await search(target, token, '琥珀')).results, []);
  const afterDelete = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(afterDelete.prepare('SELECT COUNT(*) AS n FROM anchor_versions WHERE anchor_id=?').get(anchorA.id).n, 0);
  assert.equal(afterDelete.prepare('SELECT COUNT(*) AS n FROM anchor_versions WHERE anchor_id=?').get(anchorPlain.id).n, 1);
  assert.deepEqual(afterDelete.prepare('PRAGMA foreign_key_check').all(), []);
  afterDelete.close();
});

test('P3.5 reflection save: body, dimensions and anchor changes commit together; stale bindings conflict and roll everything back', async (t) => {
  const dataDir = tempDir(t);
  copyModule(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, 'P3.5原子保存账号');
  await enableReflection(runtime, token);

  const dimsBefore = ok(await api(runtime, token, 'GET', '/dimensions')).dimensions;
  const composition = await createReflection(runtime, token, '原子新建的反思：正文、标签和锚点要一起出现。', {
    newDimensionNames: ['原子维度'],
    anchorChanges: {
      create: [{ body: '原子新增锚点甲：保留原来的换行。\n第二行。' }, { body: '原子新增锚点乙。' }],
    },
  });
  assert.equal(composition.anchorCount, 2);
  assert.equal(composition.dimensions.length, 1);
  assert.equal(composition.dimensions[0].name, '原子维度');
  let dims = ok(await api(runtime, token, 'GET', '/dimensions')).dimensions;
  assert.equal(dims.length, dimsBefore.length + 1);
  const createdAnchor = await listAnchors(runtime, token, `?reflectionId=${encodeURIComponent(composition.id)}`);
  assert.equal(createdAnchor.length, 2);
  assert.ok(createdAnchor.every((item) => item.versionNo === 1 && item.status === '未验证'));
  assert.equal(createdAnchor.find((item) => item.body.includes('\n第二行。')).body, '原子新增锚点甲：保留原来的换行。\n第二行。');

  const reflectionA = await createReflection(runtime, token, '反思甲原文：最初的段落。', { dimensionIds: [composition.dimensions[0].id] });
  const reflectionB = await createReflection(runtime, token, '反思乙原文：锚点们暂时的家。');
  await delay();
  const anchorOnA = await createAnchor(runtime, token, reflectionA.id, '甲的原锚点第一版：山岚。');
  await delay();
  await editAnchor(runtime, token, anchorOnA.id, '甲的原锚点第二版：朝露。');
  await delay();
  await changeStatus(runtime, token, anchorOnA.id, '验证中');
  const anchorOnB = await createAnchor(runtime, token, reflectionB.id, '乙的待换绑锚点第一版：流星。');
  await delay();
  const anchorOnB2 = await createAnchor(runtime, token, reflectionB.id, '乙的待换绑锚点第二枚：晚霞。');

  const anchorOnABefore = await anchorDetail(runtime, token, anchorOnA.id);
  const anchorOnBBefore = await anchorDetail(runtime, token, anchorOnB.id);
  const reflectionBBefore = (await listReflections(runtime, token)).find((item) => item.id === reflectionB.id);

  // Existing reflection + existing owner anchor + brand-new anchor are saved
  // by one request. Old fields stay valid; anchorChanges is additive.
  const savedA = await editReflection(runtime, token, reflectionA.id, {
    body: '反思甲原文：换绑保存后的段落。',
    dimensionIds: [composition.dimensions[0].id],
    newDimensionNames: ['保存时新增维度'],
    anchorChanges: {
      create: [{ body: '反思甲里直接新增的第二枚锚点：星河。' }],
      bind: [{ id: anchorOnB.id, fromReflectionId: reflectionB.id }],
    },
  });
  assert.equal(savedA.body, '反思甲原文：换绑保存后的段落。');
  assert.deepEqual(savedA.dimensions.map((item) => item.name).sort(), ['保存时新增维度', '原子维度'].sort());
  assert.equal(savedA.anchorCount, 3);
  const anchorsOnA = await listAnchors(runtime, token, `?reflectionId=${encodeURIComponent(reflectionA.id)}`);
  assert.equal(anchorsOnA.length, 3);
  assert.deepEqual(anchorsOnA.map((item) => item.id).sort(), [anchorOnA.id, anchorOnB.id, anchorsOnA.find((item) => item.body.includes('星河')).id].sort());
  const newAnchorOnA = anchorsOnA.find((item) => item.body === '反思甲里直接新增的第二枚锚点：星河。');
  assert.ok(newAnchorOnA);
  assert.equal(newAnchorOnA.versionNo, 1);

  const movedA = await anchorDetail(runtime, token, anchorOnB.id);
  assert.equal(movedA.anchor.reflectionId, reflectionA.id);
  assert.equal(movedA.anchor.updatedAt, anchorOnBBefore.anchor.updatedAt);
  assert.equal(movedA.anchor.createdAt, anchorOnBBefore.anchor.createdAt);
  assert.equal(movedA.anchor.versionNo, 1);
  assert.equal(movedA.anchor.status, '未验证');
  assert.deepEqual(movedA.versions, anchorOnBBefore.versions);
  const oldB = (await listReflections(runtime, token)).find((item) => item.id === reflectionB.id);
  assert.equal(oldB.anchorCount, 1);
  assert.equal(oldB.body, reflectionBBefore.body);
  assert.equal(oldB.createdAt, reflectionBBefore.createdAt);
  assert.deepEqual(oldB.dimensions, reflectionBBefore.dimensions);
  assert.equal(oldB.updatedAt, reflectionBBefore.updatedAt, 'moving an anchor out must not rewrite the old reflection');
  assert.deepEqual((await listAnchors(runtime, token, `?reflectionId=${encodeURIComponent(reflectionB.id)}`)).map((item) => item.id), [anchorOnB2.id]);
  assert.ok((await listReflections(runtime, token)).find((item) => item.id === composition.id).dimensions.some((tag) => tag.name === '原子维度'));
  assert.equal((await search(runtime, token, '流星')).results[0].reflectionId, reflectionA.id);

  // Unbind the old anchor, bind another from B, create one more: all in one save.
  const savedB = await editReflection(runtime, token, reflectionA.id, {
    dimensionIds: savedA.dimensions.map((item) => item.id),
    newDimensionNames: ['移出时新增维度'],
    anchorChanges: {
      create: [{ body: '同一次保存里新增的锚点：远山。' }],
      bind: [{ id: anchorOnB2.id, fromReflectionId: reflectionB.id }],
      unbind: [anchorOnA.id],
    },
  });
  assert.equal(savedB.anchorCount, 4);
  assert.deepEqual(savedB.dimensions.map((item) => item.name).sort(), ['保存时新增维度', '原子维度', '移出时新增维度'].sort());
  const anchorOnAAfterUnbind = await anchorDetail(runtime, token, anchorOnA.id);
  assert.equal(anchorOnAAfterUnbind.anchor.reflectionId, null);
  assert.equal(anchorOnAAfterUnbind.anchor.reflection, null);
  assert.equal(anchorOnAAfterUnbind.anchor.versionNo, 2);
  assert.equal(anchorOnAAfterUnbind.anchor.status, '验证中');
  assert.equal(anchorOnAAfterUnbind.anchor.updatedAt, anchorOnABefore.anchor.updatedAt);
  assert.equal(anchorOnAAfterUnbind.anchor.statusChangedAt, anchorOnABefore.anchor.statusChangedAt);
  assert.deepEqual(anchorOnAAfterUnbind.versions, anchorOnABefore.versions);
  assert.equal((await listAnchors(runtime, token, `?reflectionId=${encodeURIComponent(reflectionB.id)}`)).length, 0);
  assert.deepEqual((await search(runtime, token, '朝露')).results.map((item) => [item.kind, item.id, item.reflectionId]), [['anchor', anchorOnA.id, null]]);

  // A stale source reflection must reject the entire save, including its body,
  // dimension creation and new anchor creation. There must be no partial write.
  const currentReflection = (await listReflections(runtime, token)).find((item) => item.id === reflectionA.id);
  const anchorsBeforeFailure = await listAnchors(runtime, token);
  const dimsBeforeFailure = ok(await api(runtime, token, 'GET', '/dimensions')).dimensions;
  const failed = await api(runtime, token, 'PATCH', `/reflections/${reflectionA.id}`, {
    body: '冲突请求：这段正文绝不能写入。',
    newDimensionNames: ['冲突请求的新维度'],
    anchorChanges: {
      create: [{ body: '冲突请求里新增的锚点绝不能存在。' }],
      bind: [{ id: anchorOnA.id, fromReflectionId: reflectionB.id }],
    },
  });
  assert.equal(failed.status, 409, failed.text);
  assert.equal(failed.body.error.code, 'ANCHOR_BINDING_CONFLICT');
  assert.match(failed.body.error.message, /归属/);
  assert.deepEqual((await listReflections(runtime, token)).find((item) => item.id === reflectionA.id), currentReflection);
  assert.deepEqual(await listAnchors(runtime, token), anchorsBeforeFailure);
  assert.deepEqual(ok(await api(runtime, token, 'GET', '/dimensions')).dimensions, dimsBeforeFailure);
  assert.deepEqual((await search(runtime, token, '绝不能')).results, []);

  // Unbinding an anchor that no longer belongs to this reflection also rolls
  // back the body and dimension edits that came before it in the same request.
  const staleUnbind = await api(runtime, token, 'PATCH', `/reflections/${reflectionA.id}`, {
    body: '不应写入的第二次请求。',
    newDimensionNames: ['第二次请求的新维度'],
    anchorChanges: { unbind: [anchorOnA.id] },
  });
  assert.equal(staleUnbind.status, 409, staleUnbind.text);
  assert.equal(staleUnbind.body.error.code, 'ANCHOR_BINDING_CONFLICT');
  assert.deepEqual((await listReflections(runtime, token)).find((item) => item.id === reflectionA.id), currentReflection);
  assert.deepEqual(await listAnchors(runtime, token), anchorsBeforeFailure);
  assert.deepEqual(ok(await api(runtime, token, 'GET', '/dimensions')).dimensions, dimsBeforeFailure);

  // Payload guards and the old endpoint behaviour.
  const badChanges = await api(runtime, token, 'PATCH', `/reflections/${reflectionA.id}`, {
    anchorChanges: { unbind: [anchorOnB.id, anchorOnB.id] },
  });
  assert.equal(badChanges.status, 400, badChanges.text);
  assert.equal(badChanges.body.error.code, 'ANCHOR_CHANGE_INVALID');
  const badNested = await api(runtime, token, 'PATCH', `/reflections/${reflectionA.id}`, {
    anchorChanges: { create: [{ body: '不允许伪造字段', user_id: 'other' }] },
  });
  assert.equal(badNested.status, 400, badNested.text);
  assert.equal(badNested.body.error.code, 'FIELD_NOT_SUPPORTED');
  const emptyChanges = await api(runtime, token, 'PATCH', `/reflections/${reflectionA.id}`, {
    anchorChanges: { create: [], bind: [], unbind: [] },
  });
  assert.equal(emptyChanges.status, 400, emptyChanges.text);
  assert.equal(emptyChanges.body.error.code, 'REFLECTION_UPDATE_EMPTY');
  const oldStyleEdit = await editReflection(runtime, token, reflectionA.id, {
    dimensionIds: [composition.dimensions[0].id],
  });
  assert.equal(oldStyleEdit.anchorCount, 4, 'editing dimensions without anchorChanges leaves bindings alone');
  assert.equal((await listReflections(runtime, token)).find((item) => item.id === reflectionA.id).body, '反思甲原文：换绑保存后的段落。');

  // Deleting a reflection is still blocked while it owns anchors. Unbound
  // anchors do not count and survive a subsequent delete.
  const blocked = await api(runtime, token, 'DELETE', `/reflections/${reflectionA.id}`);
  assert.equal(blocked.status, 409, blocked.text);
  assert.equal(blocked.body.error.code, 'REFLECTION_HAS_ANCHORS');
  const currentOnA = await listAnchors(runtime, token, `?reflectionId=${encodeURIComponent(reflectionA.id)}`);
  assert.equal(currentOnA.length, 4);
  const emptied = await editReflection(runtime, token, reflectionA.id, {
    anchorChanges: { unbind: currentOnA.map((item) => item.id) },
  });
  assert.equal(emptied.anchorCount, 0);
  ok(await api(runtime, token, 'DELETE', `/reflections/${reflectionA.id}`));
  assert.equal((await api(runtime, token, 'GET', `/reflections/${reflectionA.id}`)).status, 404);
  const unboundAfterDelete = await listAnchors(runtime, token);
  assert.ok(unboundAfterDelete.some((item) => item.id === anchorOnA.id && item.reflectionId === null));
  assert.ok(unboundAfterDelete.some((item) => item.id === anchorOnB.id && item.reflectionId === null));
  assert.equal((await anchorDetail(runtime, token, anchorOnA.id)).versions.length, 2);
  assert.ok((await search(runtime, token, '星河')).results.length === 1);

  // The ordinary anchor API keeps working on unbound anchors and stays
  // compatible with old requests that do not mention anchorChanges.
  const plain = await createReflection(runtime, token, '不带任何锚点变更的旧式创建。');
  assert.equal(plain.anchorCount, 0);
  const plainEdit = await editReflection(runtime, token, plain.id, { body: '旧式正文编辑仍然可用。' });
  assert.equal(plainEdit.body, '旧式正文编辑仍然可用。');
  const oldStyleAnchor = await createAnchor(runtime, token, plain.id, '旧式接口创建的锚点。');
  assert.equal(oldStyleAnchor.versionNo, 1);
  const oldStyleAnchorEdit = await editAnchor(runtime, token, oldStyleAnchor.id, '旧式接口追加第二版。');
  assert.equal(oldStyleAnchorEdit.versionNo, 2);
  assert.equal((await anchorDetail(runtime, token, oldStyleAnchor.id)).versions.length, 2);
});

test('P3.5 migration runner: a foreign_key_check failure rolls back the anchors rebuild and removes the migration record', async (t) => {
  const dataDir = tempDir(t);
  copyModule(dataDir);
  const migrationPath = path.join(dataDir, 'modules', 'reflection', 'migrations', '004_anchor_unbound.sql');
  const original = fs.readFileSync(migrationPath, 'utf8');
  // With enforcement temporarily off the orphan row is insertable. The
  // kernel's official-step check must catch it and roll the whole rebuild back.
  fs.appendFileSync(migrationPath, "\nINSERT INTO anchor_versions (anchor_id, version_no, user_id, body, created_at) VALUES ('missing-anchor', 1, 'missing-user', '不应提交', '2026-12-18T00:00:00.000Z');\n");
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, 'P3.5迁移回滚账号');
  const failed = await request(runtime, '/api/v1/modules/reflection/enable', { method: 'POST', token });
  assert.equal(failed.status, 422, failed.text);
  assert.equal(failed.body.error.code, 'MODULE_MIGRATION_FAILED');
  assert.match(failed.body.error.message, /foreign_key_check/);
  const db = new DatabaseSync(path.join(dataDir, 'modules', 'reflection.db'), { readOnly: true });
  assert.equal(db.prepare('PRAGMA table_info(anchors)').all().find((row) => row.name === 'reflection_id').notnull, 1, 'failed rebuild is rolled back, not half-applied');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM anchors').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM anchor_versions').get().n, 0);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='anchors_new'").get().n === 0);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='anchors_search_current'").get().n === 1, 'original P3 triggers remain after rollback');
  db.close();
  const core = new DatabaseSync(path.join(dataDir, 'core.db'), { readOnly: true });
  assert.equal(core.prepare("SELECT COUNT(*) AS n FROM module_migrations WHERE module_id='reflection' AND version=4").get().n, 0);
  core.close();
  // Put the genuine migration back so the copied fixture stays unmodified on disk.
  fs.writeFileSync(migrationPath, original, 'utf8');
});

test('P3.5 anchor drawer API: create unbound, bind/unbind and edit the body together with stale-owner conflicts', async (t) => {
  const dataDir = tempDir(t);
  copyModule(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, 'P3.5锚点页账号');
  await enableReflection(runtime, token);
  const reflectionA = await createReflection(runtime, token, '锚点页反思甲：晨光落在桌面。');
  await delay();
  const reflectionB = await createReflection(runtime, token, '锚点页反思乙：晚风吹过窗边。');
  await delay();

  const created = ok(await api(runtime, token, 'POST', '/anchors', { body: '尚未绑定反思的锚点，先在锚点页写下。' }), 201).anchor;
  assert.equal(created.reflectionId, null);
  assert.equal(created.reflection, null);
  assert.equal(created.versionNo, 1);

  // Bind from unbound and append a version in the same call.
  const bound = ok(await api(runtime, token, 'PATCH', `/anchors/${created.id}`, {
    body: '绑定到反思甲时同时改写正文，旧版本必须保留。',
    reflectionId: reflectionA.id,
    fromReflectionId: null,
  })).anchor;
  assert.equal(bound.reflectionId, reflectionA.id);
  assert.equal(bound.reflection.id, reflectionA.id);
  assert.equal(bound.versionNo, 2);
  const detailAfterBind = await anchorDetail(runtime, token, created.id);
  assert.equal(detailAfterBind.versions.length, 2);
  assert.equal(detailAfterBind.versions[1].body, '尚未绑定反思的锚点，先在锚点页写下。');

  await changeStatus(runtime, token, created.id, '验证中');
  const beforeMove = (await anchorDetail(runtime, token, created.id)).anchor;
  await delay();
  const moved = ok(await api(runtime, token, 'PATCH', `/anchors/${created.id}`, {
    reflectionId: reflectionB.id,
    fromReflectionId: reflectionA.id,
  })).anchor;
  assert.equal(moved.reflectionId, reflectionB.id);
  assert.equal(moved.versionNo, beforeMove.versionNo);
  assert.equal(moved.status, '验证中');
  assert.equal(moved.statusChangedAt, beforeMove.statusChangedAt);
  assert.equal(moved.updatedAt, beforeMove.updatedAt);
  assert.equal(moved.createdAt, beforeMove.createdAt);
  assert.equal((await anchorDetail(runtime, token, created.id)).versions.length, 2);

  const afterMoveReflections = await listReflections(runtime, token);
  assert.equal(afterMoveReflections.find((item) => item.id === reflectionA.id).anchorCount, 0);
  assert.deepEqual(afterMoveReflections.find((item) => item.id === reflectionA.id).anchorStatusCounts, {});
  const reflectionBView = afterMoveReflections.find((item) => item.id === reflectionB.id);
  assert.equal(reflectionBView.anchorCount, 1);
  assert.deepEqual(reflectionBView.anchorStatusCounts, { 验证中: 1 });
  assert.equal((await search(runtime, token, '绑定到反思甲时同时改写正文')).results.filter((item) => item.kind === 'anchor').length, 1);

  const stale = await api(runtime, token, 'PATCH', `/anchors/${created.id}`, {
    body: '这次过期请求不应写入。',
    reflectionId: reflectionA.id,
    fromReflectionId: null,
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, 'ANCHOR_BINDING_CONFLICT');
  const afterStale = (await anchorDetail(runtime, token, created.id)).anchor;
  assert.equal(afterStale.reflectionId, reflectionB.id);
  assert.equal(afterStale.body, moved.body);
  assert.equal(afterStale.versionNo, 2);

  // Unbind only: no version, no timestamp or status change, history intact.
  const unboundAgain = ok(await api(runtime, token, 'PATCH', `/anchors/${created.id}`, {
    reflectionId: null,
    fromReflectionId: reflectionB.id,
  })).anchor;
  assert.equal(unboundAgain.reflectionId, null);
  assert.equal(unboundAgain.reflection, null);
  assert.equal(unboundAgain.versionNo, 2);
  assert.equal(unboundAgain.status, '验证中');
  assert.equal(unboundAgain.statusChangedAt, beforeMove.statusChangedAt);
  assert.equal(unboundAgain.updatedAt, beforeMove.updatedAt);
  const unboundSearch = await search(runtime, token, '绑定到反思甲时同时改写正文');
  assert.equal(unboundSearch.results.length, 1);
  assert.equal(unboundSearch.results[0].kind, 'anchor');
  assert.equal(unboundSearch.results[0].id, created.id);
  const reflectionsAfterUnbind = await listReflections(runtime, token);
  assert.equal(reflectionsAfterUnbind.find((item) => item.id === reflectionB.id).anchorCount, 0);

  // New-style bound create still validates the target reflection and remains unversioned until then.
  const boundCreate = ok(await api(runtime, token, 'POST', '/anchors', {
    body: '在锚点页直接新建并绑定反思甲。',
    reflectionId: reflectionA.id,
  }), 201).anchor;
  assert.equal(boundCreate.reflectionId, reflectionA.id);
  assert.equal(boundCreate.versionNo, 1);
  const missingTarget = await api(runtime, token, 'POST', '/anchors', {
    body: '不存在的目标不应创建',
    reflectionId: 'not-a-real-reflection',
  });
  assert.equal(missingTarget.status, 404);
  assert.equal((await listAnchors(runtime, token)).length, 2);
});
