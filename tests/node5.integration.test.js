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
const LEGACY_MODULE_SOURCE = path.join(ROOT, 'tests', 'fixtures', 'reflection-p1');
const PREFIX = '/api/v1/m/reflection';
const PASSWORD = 'node5 anchor acceptance passphrase';
const quietLogger = { debug() {}, info() {}, warn() {}, error(...args) { console.error('module error', ...args); } };
const cleanup = new WeakMap();
const delay = (ms = 8) => new Promise((resolve) => setTimeout(resolve, ms));

function tempDataDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cadence-node5-'));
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
  return { status: response.status, headers: response.headers, body: parsed, bytes, text };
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

async function enableReflection(runtime, token) {
  const response = await request(runtime, '/api/v1/modules/reflection/enable', {
    method: 'POST',
    token,
  });
  assert.equal(response.status, 200, response.text);
  assert.equal(response.body.module.state, 'enabled');
}

function ok(response, status = 200) {
  assert.equal(response.status, status, response.text);
  return response.body;
}

async function createReflection(runtime, token, body, extra = {}) {
  return ok(
    await api(runtime, token, 'POST', '/reflections', { body, ...extra }),
    201,
  ).reflection;
}

async function listReflections(runtime, token, query = '') {
  // P2/P3 assertions compare the pre-P3.5 shape. node6 and node7 cover the
  // added anchor summary fields.
  return ok(await api(runtime, token, 'GET', `/reflections${query}`)).reflections
    .map(({ anchorCount, anchorStatusCounts, ...reflection }) => reflection);
}

async function listDimensions(runtime, token) {
  return ok(await api(runtime, token, 'GET', '/dimensions')).dimensions;
}

async function createAnchor(runtime, token, reflectionId, body) {
  return ok(
    await api(runtime, token, 'POST', `/reflections/${reflectionId}/anchors`, { body }),
    201,
  ).anchor;
}

async function editAnchor(runtime, token, id, body) {
  return ok(await api(runtime, token, 'PATCH', `/anchors/${id}`, { body })).anchor;
}

async function listAnchors(runtime, token) {
  return ok(await api(runtime, token, 'GET', '/anchors')).anchors
    .map(({ status, statusChangedAt, ...anchor }) => anchor);
}

async function anchorDetail(runtime, token, id) {
  return ok(await api(runtime, token, 'GET', `/anchors/${id}`));
}

test('anchors P2: create many under reflections, append-only versions, input guards and deletion rules', async (t) => {
  const dataDir = tempDataDir(t);
  copyModule(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, '锚点验收');
  await enableReflection(runtime, token);

  ok(await api(runtime, null, 'GET', '/anchors'), 401);
  ok(await api(runtime, null, 'POST', '/anchors/anything', { body: '未登录' }), 401);
  assert.deepEqual(await listAnchors(runtime, token), []);

  const reflectionA = await createReflection(runtime, token, '第一条原文\n第二行保留。', {
    newDimensionNames: ['阅读', '行动'],
  });
  const reflectionB = await createReflection(runtime, token, '另一条反思的原文');
  const firstBody = '\n先做好眼前这一小步。\n  不急着想完整。  ';
  const first = await createAnchor(runtime, token, reflectionA.id, firstBody);
  assert.match(first.id, /^[0-9a-f-]{36}$/);
  assert.equal(first.reflectionId, reflectionA.id);
  assert.equal(first.body, firstBody, 'the user-written anchor text and whitespace stay exact');
  assert.equal(first.versionNo, 1);
  assert.equal(first.createdAt, first.updatedAt);
  assert.deepEqual(first.reflection, {
    id: reflectionA.id,
    body: reflectionA.body,
    createdAt: reflectionA.createdAt,
    updatedAt: reflectionA.updatedAt,
    archivedAt: null,
  });
  await delay();
  const second = await createAnchor(runtime, token, reflectionA.id, '同一条反思可以写下第二条锚点。');
  await delay();
  const third = await createAnchor(runtime, token, reflectionB.id, '另一条反思也可以有自己的锚点。');
  assert.deepEqual(
    (await listAnchors(runtime, token)).map((item) => item.id),
    [third.id, second.id, first.id],
    'anchors from different reflections are listed together, newest first',
  );
  assert.equal(first.versionNo, 1);

  const initialDetail = await anchorDetail(runtime, token, first.id);
  assert.equal(initialDetail.anchor.body, firstBody);
  assert.deepEqual(initialDetail.versions, [{
    versionNo: 1,
    body: firstBody,
    createdAt: first.createdAt,
    current: true,
  }]);

  for (const [method, suffix, body, status, code] of [
    ['post', `/reflections/${reflectionA.id}/anchors`, { body: '' }, 400, 'ANCHOR_BODY_INVALID'],
    ['post', `/reflections/${reflectionA.id}/anchors`, { body: '   \n\t ' }, 400, 'ANCHOR_BODY_INVALID'],
    ['post', `/reflections/${reflectionA.id}/anchors`, { body: '字'.repeat(10_001) }, 400, 'ANCHOR_BODY_INVALID'],
    ['post', `/reflections/${reflectionA.id}/anchors`, { body: 42 }, 400, 'ANCHOR_BODY_INVALID'],
    ['post', `/reflections/${reflectionA.id}/anchors`, { body: 'ok', user_id: 'forged-owner' }, 400, 'FIELD_NOT_SUPPORTED'],
    ['post', `/reflections/${reflectionA.id}/anchors`, null, 400, 'INVALID_BODY'],
    ['post', '/reflections/not-here/anchors', { body: '无效来源' }, 404, 'REFLECTION_NOT_FOUND'],
    ['patch', `/anchors/${first.id}`, { body: firstBody }, 400, 'ANCHOR_UNCHANGED'],
    ['patch', `/anchors/${first.id}`, { body: '\n\t' }, 400, 'ANCHOR_BODY_INVALID'],
    ['patch', `/anchors/${first.id}`, { body: 'x'.repeat(10_001) }, 400, 'ANCHOR_BODY_INVALID'],
    ['patch', `/anchors/${first.id}`, { body: 'ok', user_id: 'forged-owner' }, 400, 'FIELD_NOT_SUPPORTED'],
    ['patch', `/anchors/${first.id}`, {}, 400, 'ANCHOR_BODY_INVALID'],
    ['patch', '/anchors/not-here', { body: '没有这条锚点' }, 404, 'ANCHOR_NOT_FOUND'],
    ['get', '/anchors/not-here', undefined, 404, 'ANCHOR_NOT_FOUND'],
    ['delete', '/anchors/not-here', undefined, 404, 'ANCHOR_NOT_FOUND'],
  ]) {
    const response = await api(runtime, token, method.toUpperCase(), suffix, body);
    assert.equal(response.status, status, `${method} ${suffix}: ${response.text}`);
    assert.equal(response.body.error.code, code);
  }
  assert.equal((await anchorDetail(runtime, token, first.id)).versions.length, 1);
  assert.deepEqual((await listAnchors(runtime, token)).map((item) => item.id), [third.id, second.id, first.id]);

  const reflectionBeforeAnchorEdits = ok(await api(runtime, token, 'GET', `/reflections/${reflectionA.id}`)).reflection;
  await delay();
  const secondBody = '第二版：把这一步写得更具体。\n明天先读十分钟。';
  const v2 = await editAnchor(runtime, token, first.id, secondBody);
  assert.equal(v2.versionNo, 2);
  assert.equal(v2.createdAt, first.createdAt);
  assert.ok(v2.updatedAt > first.updatedAt);
  assert.equal(v2.body, secondBody);
  assert.equal(v2.reflectionId, reflectionA.id);
  const afterSecond = await anchorDetail(runtime, token, first.id);
  assert.deepEqual(afterSecond.versions, [
    { versionNo: 2, body: secondBody, createdAt: v2.updatedAt, current: true },
    { versionNo: 1, body: firstBody, createdAt: first.createdAt, current: false },
  ]);
  const savedV1 = afterSecond.versions[1];

  await delay();
  const thirdBody = '第三版：只追加新版本，旧版本和时间保持原样。';
  const v3 = await editAnchor(runtime, token, first.id, thirdBody);
  assert.equal(v3.versionNo, 3);
  assert.equal(v3.createdAt, first.createdAt);
  assert.ok(v3.updatedAt > v2.updatedAt);
  const afterThird = await anchorDetail(runtime, token, first.id);
  assert.deepEqual(afterThird.versions, [
    { versionNo: 3, body: thirdBody, createdAt: v3.updatedAt, current: true },
    { versionNo: 2, body: secondBody, createdAt: v2.updatedAt, current: false },
    savedV1,
  ]);
  assert.deepEqual(
    ok(await api(runtime, token, 'GET', `/reflections/${reflectionA.id}`)).reflection,
    reflectionBeforeAnchorEdits,
    'anchor edits never rewrite the bound reflection or its dimensions',
  );

  const dbPath = path.join(dataDir, 'modules', 'reflection.db');
  const raw = new DatabaseSync(dbPath);
  const anchorColumns = raw.prepare('PRAGMA table_info(anchors)').all().map((row) => row.name);
  const versionColumns = raw.prepare('PRAGMA table_info(anchor_versions)').all().map((row) => row.name);
  assert.ok(anchorColumns.includes('user_id'));
  assert.ok(versionColumns.includes('user_id'));
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM anchor_versions WHERE anchor_id=?').get(first.id).n, 3);
  assert.throws(
    () => raw.prepare('UPDATE anchor_versions SET body=? WHERE anchor_id=? AND version_no=1').run('试图覆盖旧版', first.id),
    /append-only/,
    'a version snapshot cannot be overwritten even through SQLite',
  );
  raw.close();
  assert.deepEqual((await anchorDetail(runtime, token, first.id)).versions, afterThird.versions);

  assert.equal(
    (await api(runtime, token, 'PATCH', `/anchors/${first.id}/versions/1`, { body: '试图改写旧版' })).status,
    404,
  );
  assert.equal((await api(runtime, token, 'DELETE', `/anchors/${first.id}/versions/1`)).status, 404);
  assert.equal((await api(runtime, token, 'POST', `/anchors/${first.id}/versions`, { body: '绕过版本号' })).status, 404);

  // Leaving and re-entering through the real module lifecycle preserves both
  // the current anchor and every superseded version.
  ok(await request(runtime, '/api/v1/modules/reflection/disable', { method: 'POST', token }));
  assert.equal((await api(runtime, token, 'GET', '/anchors')).status, 404);
  ok(await request(runtime, '/api/v1/modules/reflection/enable', { method: 'POST', token }));
  assert.deepEqual((await anchorDetail(runtime, token, first.id)).versions, afterThird.versions);

  ok(await api(runtime, token, 'DELETE', `/anchors/${second.id}`));
  assert.equal((await api(runtime, token, 'GET', `/anchors/${second.id}`)).status, 404);
  const check = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(check.prepare('SELECT COUNT(*) AS n FROM anchor_versions WHERE anchor_id=?').get(second.id).n, 0);
  assert.equal(check.prepare('SELECT COUNT(*) AS n FROM anchor_versions WHERE anchor_id=?').get(first.id).n, 3);
  check.close();

  const blocked = await api(runtime, token, 'DELETE', `/reflections/${reflectionA.id}`);
  assert.equal(blocked.status, 409, blocked.text);
  assert.equal(blocked.body.error.code, 'REFLECTION_HAS_ANCHORS');
  assert.match(blocked.body.error.message, /1 条锚点/);
  assert.deepEqual(
    ok(await api(runtime, token, 'GET', `/reflections/${reflectionA.id}`)).reflection,
    { ...reflectionBeforeAnchorEdits, anchorCount: 1, anchorStatusCounts: { 未验证: 1 } },
    'a blocked reflection deletion leaves its original text and tags untouched',
  );
  assert.deepEqual((await listAnchors(runtime, token)).map((item) => item.id), [third.id, first.id]);

  ok(await api(runtime, token, 'DELETE', `/anchors/${first.id}`));
  assert.equal((await api(runtime, token, 'GET', `/anchors/${first.id}`)).status, 404);
  assert.equal((await api(runtime, token, 'PATCH', `/anchors/${first.id}`, { body: '不能编辑已删除锚点' })).status, 404);
  const afterDelete = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(afterDelete.prepare('SELECT COUNT(*) AS n FROM anchors WHERE id=?').get(first.id).n, 0);
  assert.equal(afterDelete.prepare('SELECT COUNT(*) AS n FROM anchor_versions WHERE anchor_id=?').get(first.id).n, 0);
  assert.equal(afterDelete.prepare('SELECT COUNT(*) AS n FROM anchor_versions WHERE anchor_id=?').get(third.id).n, 1);
  afterDelete.close();

  ok(await api(runtime, token, 'DELETE', `/reflections/${reflectionA.id}`));
  assert.equal((await api(runtime, token, 'GET', `/reflections/${reflectionA.id}`)).status, 404);
  assert.equal((await anchorDetail(runtime, token, third.id)).versions.length, 1);
  assert.equal(ok(await api(runtime, token, 'GET', `/reflections/${reflectionB.id}`)).reflection.body, reflectionB.body);
  ok(await api(runtime, token, 'DELETE', `/anchors/${third.id}`));
  ok(await api(runtime, token, 'DELETE', `/reflections/${reflectionB.id}`));
  assert.deepEqual(await listAnchors(runtime, token), []);
});

test('anchors P2: ownership isolation returns 404 and never leaks or mutates private rows', async (t) => {
  const dataDir = tempDataDir(t);
  copyModule(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, '锚点归属验收');
  await enableReflection(runtime, token);
  const mine = await createReflection(runtime, token, '属于我的反思', { newDimensionNames: ['我的标签'] });
  const myAnchor = await createAnchor(runtime, token, mine.id, '属于我的锚点');

  const dbPath = path.join(dataDir, 'modules', 'reflection.db');
  const db = new DatabaseSync(dbPath);
  const stamp = new Date().toISOString();
  db.prepare('INSERT INTO reflections (id,user_id,body,created_at,updated_at) VALUES (?,?,?,?,?)')
    .run('foreign-reflection', 'another-user', '别人的反思正文', stamp, stamp);
  db.prepare('INSERT INTO anchors (id,user_id,reflection_id,current_version_no,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .run('foreign-anchor', 'another-user', 'foreign-reflection', 1, stamp, stamp);
  db.prepare('INSERT INTO anchor_versions (anchor_id,version_no,user_id,body,created_at) VALUES (?,?,?,?,?)')
    .run('foreign-anchor', 1, 'another-user', '别人的锚点第一版', stamp);
  db.close();

  assert.deepEqual((await listAnchors(runtime, token)).map((item) => item.id), [myAnchor.id]);
  for (const [method, suffix, body, code] of [
    ['GET', '/anchors/foreign-anchor', undefined, 'ANCHOR_NOT_FOUND'],
    ['PATCH', '/anchors/foreign-anchor', { body: '尝试越权修改' }, 'ANCHOR_NOT_FOUND'],
    ['PATCH', '/anchors/foreign-anchor', null, 'ANCHOR_NOT_FOUND'],
    ['PATCH', '/anchors/foreign-anchor', { body: 'ok', user_id: 'forged' }, 'ANCHOR_NOT_FOUND'],
    ['DELETE', '/anchors/foreign-anchor', undefined, 'ANCHOR_NOT_FOUND'],
    ['POST', '/reflections/foreign-reflection/anchors', { body: '尝试绑定别人的反思' }, 'REFLECTION_NOT_FOUND'],
    ['POST', '/reflections/foreign-reflection/anchors', null, 'REFLECTION_NOT_FOUND'],
    ['GET', '/anchors/foreign-reflection', undefined, 'ANCHOR_NOT_FOUND'],
  ]) {
    const response = await api(runtime, token, method, suffix, body);
    assert.equal(response.status, 404, `${method} ${suffix}: ${response.text}`);
    assert.equal(response.body.error.code, code);
  }
  assert.equal((await api(runtime, token, 'DELETE', '/reflections/foreign-reflection')).status, 404);
  assert.equal((await api(runtime, token, 'GET', '/reflections/foreign-reflection')).status, 404);

  const check = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(check.prepare('SELECT COUNT(*) AS n FROM anchors').get().n, 2);
  assert.equal(check.prepare('SELECT COUNT(*) AS n FROM anchor_versions').get().n, 2);
  assert.equal(check.prepare('SELECT body FROM anchors JOIN anchor_versions v ON v.anchor_id=anchors.id AND v.user_id=anchors.user_id WHERE anchors.id=?').get('foreign-anchor').body, '别人的锚点第一版');
  assert.equal(check.prepare('SELECT COUNT(*) AS n FROM anchors WHERE reflection_id=?').get('foreign-reflection').n, 1);
  check.close();

  ok(await api(runtime, token, 'DELETE', `/anchors/${myAnchor.id}`));
  const remaining = await listAnchors(runtime, token);
  assert.deepEqual(remaining, [], 'the other user’s anchor is still absent from this account’s list');
});

test('anchors P2: restoring a genuine P1 backup runs 002 on enable and keeps old reflections and dimensions', async (t) => {
  const oldDir = tempDataDir(t);
  copyModule(oldDir, LEGACY_MODULE_SOURCE);
  const oldHost = await start(t, oldDir);
  const oldToken = await setup(oldHost, '旧版备份账号');
  await enableReflection(oldHost, oldToken);

  const oldFirst = await createReflection(oldHost, oldToken, '旧版本里写下的第一条。\n原文和时间都要在。', {
    newDimensionNames: ['成长', '阅读'],
  });
  await delay();
  const oldSecond = await createReflection(oldHost, oldToken, '旧版本里的第二条，也带着标签。', {
    newDimensionNames: ['复盘', '成长'],
  });
  const expectedReflections = await listReflections(oldHost, oldToken);
  const expectedDimensions = await listDimensions(oldHost, oldToken);
  assert.equal(expectedReflections.length, 2);
  assert.equal(expectedDimensions.length, 3);
  const legacySchema = new DatabaseSync(path.join(oldDir, 'modules', 'reflection.db'), { readOnly: true });
  assert.deepEqual(
    legacySchema.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((row) => row.name),
    ['dimensions', 'reflection_dimensions', 'reflections'],
    'the fixture really is a database from before 002 existed',
  );
  legacySchema.close();

  const backup = ok(await request(oldHost, '/api/v1/backups', { method: 'POST', token: oldToken }), 201).backup;
  const downloaded = await request(oldHost, `/api/v1/backups/${backup.filename}/download`, { token: oldToken });
  assert.equal(downloaded.status, 200, downloaded.text);
  const legacyMigrationRows = new DatabaseSync(path.join(oldDir, 'core.db'), { readOnly: true });
  assert.deepEqual(
    legacyMigrationRows.prepare("SELECT version FROM module_migrations WHERE module_id='reflection' ORDER BY version").all().map((row) => row.version),
    [1],
  );
  legacyMigrationRows.close();
  await oldHost.close();

  const importedDir = tempDataDir(t);
  copyModule(importedDir);
  const target = await start(t, importedDir);
  const temporaryToken = await setup(target, '临时恢复接收账号');
  const restored = ok(await request(target, '/api/v1/restore', {
    method: 'POST',
    token: temporaryToken,
    raw: downloaded.bytes,
  }));
  assert.equal(restored.restored, true);
  assert.equal(restored.reloginRequired, true);
  assert.equal((await request(target, '/api/v1/auth/me', { token: temporaryToken })).status, 401);

  const importedToken = await login(target, '旧版备份账号');
  assert.deepEqual(
    await listReflections(target, importedToken),
    expectedReflections.map((item) => ({ ...item, archivedAt: null })),
    'old reflections come back byte-for-byte in the same order with their original timestamps',
  );
  assert.deepEqual(await listDimensions(target, importedToken), expectedDimensions);
  assert.deepEqual(await listAnchors(target, importedToken), []);
  const modules = ok(await request(target, '/api/v1/modules', { token: importedToken }));
  const reflectionModule = modules.modules.find((item) => item.id === 'reflection');
  assert.equal(reflectionModule.state, 'enabled');
  assert.equal(reflectionModule.error, null);

  const upgraded = new DatabaseSync(path.join(importedDir, 'modules', 'reflection.db'), { readOnly: true });
  assert.ok(
    upgraded.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((row) => row.name).includes('anchors'),
  );
  assert.ok(
    upgraded.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map((row) => row.name).includes('anchor_versions'),
  );
  assert.equal(upgraded.prepare('SELECT COUNT(*) AS n FROM reflections').get().n, 2);
  assert.equal(upgraded.prepare('SELECT COUNT(*) AS n FROM dimensions').get().n, 3);
  assert.equal(upgraded.prepare('SELECT COUNT(*) AS n FROM reflection_dimensions').get().n, 4);
  upgraded.close();
  const migrationHistory = new DatabaseSync(path.join(importedDir, 'core.db'), { readOnly: true });
  assert.deepEqual(
    migrationHistory.prepare("SELECT version, filename FROM module_migrations WHERE module_id='reflection' ORDER BY version").all().map((row) => ({ ...row })),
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
  migrationHistory.close();

  const oldOne = expectedReflections.find((item) => item.id === oldFirst.id);
  const oldTwo = expectedReflections.find((item) => item.id === oldSecond.id);
  assert.ok(oldOne.body.includes('\n原文和时间都要在。'));
  assert.ok(oldTwo.dimensions.length === 2);
  const newAnchor = await createAnchor(target, importedToken, oldFirst.id, '升级后，在旧反思上写下第一枚锚点。');
  assert.equal(newAnchor.versionNo, 1);
  const evolved = await editAnchor(target, importedToken, newAnchor.id, '升级后的第二版。');
  assert.equal(evolved.versionNo, 2);
  assert.equal((await anchorDetail(target, importedToken, newAnchor.id)).versions.length, 2);
});

test('anchors P2: backup and restore on a fresh directory keep current anchors and every archived version', async (t) => {
  const sourceDir = tempDataDir(t);
  copyModule(sourceDir);
  const source = await start(t, sourceDir);
  const sourceToken = await setup(source, '锚点备份账号');
  await enableReflection(source, sourceToken);
  const reflection = await createReflection(source, sourceToken, '备份所绑定的反思原文。', {
    newDimensionNames: ['阅读', '复盘'],
  });
  await delay();
  const anchor = await createAnchor(source, sourceToken, reflection.id, '锚点第一版。');
  await delay();
  await editAnchor(source, sourceToken, anchor.id, '锚点第二版，保留原样换行。\n第二行。');
  await delay();
  const current = await editAnchor(source, sourceToken, anchor.id, '锚点第三版，也是这份快照的当前版。');
  await delay();
  const other = await createAnchor(source, sourceToken, reflection.id, '同一反思上的另一条锚点。');
  const expectedReflections = await listReflections(source, sourceToken);
  const expectedDimensions = await listDimensions(source, sourceToken);
  const expectedAnchors = await listAnchors(source, sourceToken);
  const expectedHistory = (await anchorDetail(source, sourceToken, anchor.id)).versions;
  assert.equal(expectedHistory.length, 3);
  assert.equal(current.versionNo, 3);

  const backup = ok(await request(source, '/api/v1/backups', { method: 'POST', token: sourceToken }), 201).backup;
  const downloaded = await request(source, `/api/v1/backups/${backup.filename}/download`, { token: sourceToken });
  assert.equal(downloaded.status, 200);
  await delay();
  await editAnchor(source, sourceToken, anchor.id, '快照以后才写的第四版，不应进入恢复结果。');
  await api(source, sourceToken, 'DELETE', `/anchors/${other.id}`);
  await createReflection(source, sourceToken, '快照以后才写的反思，不应进入恢复结果。');
  await source.close();

  const targetDir = tempDataDir(t);
  copyModule(targetDir);
  const target = await start(t, targetDir);
  const receivingToken = await setup(target, '临时恢复账号');
  ok(await request(target, '/api/v1/restore', {
    method: 'POST',
    token: receivingToken,
    raw: downloaded.bytes,
  }));
  assert.equal((await request(target, '/api/v1/auth/me', { token: receivingToken })).status, 401);
  const restoredToken = await login(target, '锚点备份账号');

  assert.deepEqual(await listReflections(target, restoredToken), expectedReflections);
  assert.deepEqual(await listDimensions(target, restoredToken), expectedDimensions);
  assert.deepEqual(await listAnchors(target, restoredToken), expectedAnchors);
  assert.deepEqual((await anchorDetail(target, restoredToken, anchor.id)).versions, expectedHistory);
  assert.deepEqual((await anchorDetail(target, restoredToken, other.id)).versions, [{
    versionNo: 1,
    body: '同一反思上的另一条锚点。',
    createdAt: other.createdAt,
    current: true,
  }]);

  await delay();
  const appended = await editAnchor(target, restoredToken, anchor.id, '恢复之后，从第三版继续追加第四版。');
  assert.equal(appended.versionNo, 4, 'the version counter comes from the restored history, not from pre-restore live data');
  assert.equal(appended.createdAt, current.createdAt);
  assert.ok(appended.updatedAt > current.updatedAt);
  const afterRestore = (await anchorDetail(target, restoredToken, anchor.id)).versions;
  assert.equal(afterRestore.length, 4);
  assert.deepEqual(
    afterRestore.slice(1),
    expectedHistory.map((entry) => ({ ...entry, current: false })),
    'all three restored versions keep their text and timestamps, and are now history below the new current version',
  );
  assert.equal(afterRestore[0].current, true);
  assert.equal(afterRestore[0].body, '恢复之后，从第三版继续追加第四版。');
});
