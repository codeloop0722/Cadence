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
const PASSWORD = 'node10 P5 archive acceptance passphrase';
const quietLogger = { debug() {}, info() {}, warn() {}, error(...args) { console.error('module error', ...args); } };
const cleanup = new WeakMap();

function tempDataDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cadence-node10-'));
  let state = cleanup.get(t);
  if (!state) {
    state = { runtimes: [], dirs: [] };
    cleanup.set(t, state);
    t.after(async () => {
      for (const runtime of state.runtimes) await runtime.close().catch(() => {});
      for (const item of state.dirs) fs.rmSync(item, { recursive: true, force: true, maxRetries: 8, retryDelay: 60 });
    });
  }
  state.dirs.push(dir);
  return dir;
}

async function start(t, dataDir) {
  const runtime = await startCadenceHost({
    dataDir, port: 0, bcryptCost: 4, logger: false, moduleLogger: quietLogger,
    moduleDrainTimeoutMs: 1500, maintenanceDrainTimeoutMs: 4000,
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
  const response = await fetch(`${runtime.origin}${pathname}`, { method: options.method ?? 'GET', headers, body });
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
  const response = await request(runtime, '/setup', { method: 'POST', body: { credential, username, password: PASSWORD } });
  assert.equal(response.status, 201, response.text);
  return response.body.token;
}

async function login(runtime, username) {
  const response = await request(runtime, '/api/v1/auth/login', { method: 'POST', body: { username, password: PASSWORD } });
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
  const response = await request(runtime, '/api/v1/modules/reflection/enable', { method: 'POST', token });
  assert.equal(response.status, 200, response.text);
  assert.equal(response.body.module.state, 'enabled');
}

async function setupWorkspace(t, username) {
  const dataDir = tempDataDir(t);
  copyModule(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, username);
  await enableReflection(runtime, token);
  return { dataDir, runtime, token };
}

async function createReflection(runtime, token, body) {
  return ok(await api(runtime, token, 'POST', '/reflections', { body }), 201).reflection;
}

async function createBoundAnchor(runtime, token, reflectionId, body) {
  return ok(await api(runtime, token, 'POST', `/reflections/${reflectionId}/anchors`, { body }), 201).anchor;
}

async function createUnboundAnchor(runtime, token, body) {
  return ok(await api(runtime, token, 'POST', '/anchors', { body }), 201).anchor;
}

async function changeStatus(runtime, token, id, status) {
  return ok(await api(runtime, token, 'PATCH', `/anchors/${id}/status`, { status })).anchor;
}

const archive = async (runtime, token, kind, id, archived) => ok(
  await api(runtime, token, 'PATCH', `/${kind}/${id}/archive`, { archived }),
)[`${kind.slice(0, -1)}`];

const statuses = (未验证, 验证中, 已确认, 已放弃) => ({ 未验证, 验证中, 已确认, 已放弃 });

test('P5 archive: reversible visibility, active-only counts/search, unchanged content and deletion protection', async (t) => {
  const { dataDir, runtime, token } = await setupWorkspace(t, 'P5归档验收');
  const rActive = await createReflection(runtime, token, '活跃反思保留的词 zebraactive。');
  const rArchived = await createReflection(runtime, token, '准备归档的反思 amberreflect 独有。');
  const aActive = await createBoundAnchor(runtime, token, rActive.id, '活跃锚点保留词 amberbound。');
  const aFollow = await createBoundAnchor(runtime, token, rArchived.id, '来源反思归档后仍活跃的锚点 amberfollow。');
  const aFree = await createUnboundAnchor(runtime, token, '稍后单独归档的未关联锚点。');
  await changeStatus(runtime, token, aActive.id, '验证中');
  await changeStatus(runtime, token, aFree.id, '已确认');

  const before = ok(await api(runtime, token, 'GET', '/overview'));
  assert.deepEqual(before, {
    range: 'all', since: null,
    current: { reflections: 2, anchors: 3, unboundAnchors: 1, statuses: statuses(1, 1, 1, 0) },
    period: { newReflections: 2, newAnchors: 3, statusChangedAnchors: 2 },
    archived: { reflections: 0, anchors: 0 },
  });
  const original = ok(await api(runtime, token, 'GET', `/reflections/${rArchived.id}`)).reflection;
  const archivedReflection = await archive(runtime, token, 'reflections', rArchived.id, true);
  assert.ok(archivedReflection.archivedAt);
  assert.equal(archivedReflection.body, original.body);
  assert.equal(archivedReflection.createdAt, original.createdAt);
  assert.equal(archivedReflection.updatedAt, original.updatedAt);
  assert.equal(archivedReflection.anchorCount, 1);
  assert.equal((await archive(runtime, token, 'reflections', rArchived.id, true)).archivedAt, archivedReflection.archivedAt, 'repeat archive is a no-op');

  assert.deepEqual(ok(await api(runtime, token, 'GET', '/reflections')).reflections.map((r) => r.id), [rActive.id]);
  assert.deepEqual(ok(await api(runtime, token, 'GET', '/reflections?archived=true')).reflections.map((r) => r.id), [rArchived.id]);
  assert.deepEqual(ok(await api(runtime, token, 'GET', '/reflections?archived=1')).reflections.map((r) => r.id), [rArchived.id]);
  assert.equal((await api(runtime, token, 'GET', '/reflections?archived=yes')).body.error.code, 'FILTER_INVALID');
  assert.equal((await api(runtime, token, 'GET', '/anchors?archived=maybe')).body.error.code, 'FILTER_INVALID');

  const activeAnchors = ok(await api(runtime, token, 'GET', '/anchors')).anchors;
  assert.deepEqual(activeAnchors.map((a) => a.id).sort(), [aActive.id, aFollow.id, aFree.id].sort());
  const follow = activeAnchors.find((a) => a.id === aFollow.id);
  assert.equal(follow.archivedAt, null);
  assert.equal(follow.sourceArchived, true);
  assert.equal(follow.reflection.archivedAt, archivedReflection.archivedAt);
  assert.equal(follow.versionNo, 1);
  assert.equal(follow.statusChangedAt, null, 'an untouched initial status has no manual change time');

  const afterReflectionArchive = ok(await api(runtime, token, 'GET', '/overview'));
  assert.deepEqual(afterReflectionArchive, {
    range: 'all', since: null,
    current: { reflections: 1, anchors: 3, unboundAnchors: 1, statuses: statuses(1, 1, 1, 0) },
    period: { newReflections: 1, newAnchors: 3, statusChangedAnchors: 2 },
    archived: { reflections: 1, anchors: 0 },
  });
  for (const range of ['7d', '30d']) {
    const scoped = ok(await api(runtime, token, 'GET', `/overview?range=${range}`));
    assert.deepEqual(scoped.archived, { reflections: 1, anchors: 0 }, 'archive totals are independent of the active window');
    assert.equal(scoped.current.reflections, 1);
  }
  assert.deepEqual(ok(await api(runtime, token, 'GET', '/search?q=amberreflect')).results, []);
  const followHits = ok(await api(runtime, token, 'GET', '/search?q=amberfollow')).results;
  assert.equal(followHits.length, 1);
  assert.equal(followHits[0].kind, 'anchor');
  assert.equal(followHits[0].id, aFollow.id);
  assert.equal(followHits[0].sourceArchived, true);

  const aActiveBefore = ok(await api(runtime, token, 'GET', `/anchors/${aActive.id}`));
  const archivedAnchor = await archive(runtime, token, 'anchors', aActive.id, true);
  assert.ok(archivedAnchor.archivedAt);
  assert.equal(archivedAnchor.body, aActiveBefore.anchor.body);
  assert.equal(archivedAnchor.versionNo, 1);
  assert.equal(archivedAnchor.updatedAt, aActiveBefore.anchor.updatedAt);
  assert.equal(archivedAnchor.status, '验证中');
  assert.equal(archivedAnchor.statusChangedAt, aActiveBefore.anchor.statusChangedAt);
  assert.equal(archivedAnchor.reflection.archivedAt, null);
  assert.equal((await archive(runtime, token, 'anchors', aActive.id, true)).archivedAt, archivedAnchor.archivedAt, 'repeat anchor archive is a no-op');

  const activeReflection = ok(await api(runtime, token, 'GET', `/reflections/${rActive.id}`)).reflection;
  assert.equal(activeReflection.archivedAt, null);
  assert.equal(activeReflection.anchorCount, 0, 'summary counts only active anchors');
  assert.deepEqual(activeReflection.anchorStatusCounts, {});
  assert.equal(ok(await api(runtime, token, 'GET', `/anchors/${aActive.id}`)).versions.length, 1);
  assert.equal(ok(await api(runtime, token, 'GET', '/search?q=amberbound')).results.length, 0);
  assert.equal(ok(await api(runtime, token, 'GET', '/overview')).current.statuses.验证中, 0);
  assert.deepEqual(ok(await api(runtime, token, 'GET', '/overview')).archived, { reflections: 1, anchors: 1 });

  const blockedActive = await api(runtime, token, 'DELETE', `/reflections/${rActive.id}`);
  assert.equal(blockedActive.status, 409, blockedActive.text);
  assert.equal(blockedActive.body.error.code, 'REFLECTION_HAS_ANCHORS');
  const blockedArchived = await api(runtime, token, 'DELETE', `/reflections/${rArchived.id}`);
  assert.equal(blockedArchived.status, 409, blockedArchived.text);
  assert.equal(blockedArchived.body.error.code, 'REFLECTION_HAS_ANCHORS');

  const restoredAnchor = await archive(runtime, token, 'anchors', aActive.id, false);
  assert.equal(restoredAnchor.archivedAt, null);
  assert.equal(restoredAnchor.updatedAt, aActiveBefore.anchor.updatedAt);
  assert.equal(restoredAnchor.status, '验证中');
  assert.equal(restoredAnchor.statusChangedAt, aActiveBefore.anchor.statusChangedAt);
  assert.equal((await archive(runtime, token, 'anchors', aActive.id, false)).archivedAt, null);
  const activeAgain = ok(await api(runtime, token, 'GET', `/reflections/${rActive.id}`)).reflection;
  assert.equal(activeAgain.anchorCount, 1);
  assert.equal(activeAgain.anchorStatusCounts.验证中, 1);
  assert.equal(ok(await api(runtime, token, 'GET', '/search?q=amberbound')).results[0].id, aActive.id);

  await archive(runtime, token, 'anchors', aFree.id, true);
  const freeArchived = ok(await api(runtime, token, 'GET', '/anchors?archived=true')).anchors;
  assert.deepEqual(freeArchived.map((a) => a.id), [aFree.id]);
  assert.equal(freeArchived[0].archivedAt !== null, true);
  assert.equal(freeArchived[0].status, '已确认');
  const afterFreeArchive = ok(await api(runtime, token, 'GET', '/overview'));
  assert.deepEqual(afterFreeArchive.current, { reflections: 1, anchors: 2, unboundAnchors: 0, statuses: statuses(1, 1, 0, 0) });
  assert.deepEqual(afterFreeArchive.period, { newReflections: 1, newAnchors: 2, statusChangedAnchors: 1 });
  assert.deepEqual(afterFreeArchive.archived, { reflections: 1, anchors: 1 });
  const restoredFree = await archive(runtime, token, 'anchors', aFree.id, false);
  assert.equal(restoredFree.archivedAt, null);
  assert.equal(restoredFree.status, '已确认');
  assert.equal(restoredFree.statusChangedAt, freeArchived[0].statusChangedAt);
  assert.equal(ok(await api(runtime, token, 'GET', '/overview')).current.unboundAnchors, 1);

  for (const body of [{}, { archived: 'true' }, { archived: 1 }]) {
    const bad = await api(runtime, token, 'PATCH', `/reflections/${rActive.id}/archive`, body);
    assert.equal(bad.status, 400, bad.text);
    assert.equal(bad.body.error.code, 'ARCHIVE_STATE_INVALID');
  }
  const unsupported = await api(runtime, token, 'PATCH', `/anchors/${aActive.id}/archive`, { archived: true, extra: true });
  assert.equal(unsupported.status, 400);
  assert.equal(unsupported.body.error.code, 'FIELD_NOT_SUPPORTED');

  const raw = new DatabaseSync(path.join(dataDir, 'modules', 'reflection.db'));
  const stamp = new Date().toISOString();
  try {
    raw.prepare('INSERT INTO reflections (id,user_id,body,created_at,updated_at,archived_at) VALUES (?,?,?,?,?,?)')
      .run('foreign-reflection-archive', 'another-user', '别人的反思。', stamp, stamp, null);
    raw.prepare('INSERT INTO anchors (id,user_id,reflection_id,current_version_no,created_at,updated_at) VALUES (?,?,?,?,?,?)')
      .run('foreign-anchor-archive', 'another-user', null, 1, stamp, stamp);
  } finally {
    raw.close();
  }
  const foreignReflection = await api(runtime, token, 'PATCH', '/reflections/foreign-reflection-archive/archive', { archived: true });
  assert.equal(foreignReflection.status, 404);
  assert.equal(foreignReflection.body.error.code, 'REFLECTION_NOT_FOUND');
  const foreignAnchor = await api(runtime, token, 'PATCH', '/anchors/foreign-anchor-archive/archive', { archived: true });
  assert.equal(foreignAnchor.status, 404);
  assert.equal(foreignAnchor.body.error.code, 'ANCHOR_NOT_FOUND');
  assert.deepEqual(ok(await api(runtime, token, 'GET', '/reflections')).reflections.map((r) => r.id), [rActive.id]);
  assert.deepEqual(ok(await api(runtime, token, 'GET', '/anchors')).anchors.map((a) => a.id).sort(), [aActive.id, aFollow.id, aFree.id].sort());
  assert.equal((await api(runtime, null, 'GET', '/overview')).status, 401);
});

test('P5 compatibility: an old backup upgrades through 005 with old content active and searchable', async (t) => {
  const oldDir = tempDataDir(t);
  copyModule(oldDir, LEGACY_MODULE_SOURCE);
  const oldHost = await start(t, oldDir);
  const oldToken = await setup(oldHost, 'P5旧备份账号');
  await enableReflection(oldHost, oldToken);
  const oldReflection = ok(await api(oldHost, oldToken, 'POST', '/reflections', {
    body: '旧版本写下的原文 legacyarchiveword 一字不改。', newDimensionNames: ['旧标签'],
  }), 201).reflection;
  const oldSchema = new DatabaseSync(path.join(oldDir, 'modules', 'reflection.db'), { readOnly: true });
  assert.deepEqual(
    oldSchema.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((row) => row.name),
    ['dimensions', 'reflection_dimensions', 'reflections'],
  );
  oldSchema.close();
  const backup = ok(await request(oldHost, '/api/v1/backups', { method: 'POST', token: oldToken }), 201).backup;
  const downloaded = await request(oldHost, `/api/v1/backups/${backup.filename}/download`, { token: oldToken });
  assert.equal(downloaded.status, 200, downloaded.text);
  await oldHost.close();

  const importedDir = tempDataDir(t);
  copyModule(importedDir);
  const target = await start(t, importedDir);
  const temporaryToken = await setup(target, '临时接收账号');
  const restored = ok(await request(target, '/api/v1/restore', { method: 'POST', token: temporaryToken, raw: downloaded.bytes }));
  assert.equal(restored.restored, true);
  assert.equal(restored.reloginRequired, true);
  const token = await login(target, 'P5旧备份账号');
  const reflections = ok(await api(target, token, 'GET', '/reflections')).reflections;
  assert.equal(reflections.length, 1);
  assert.equal(reflections[0].id, oldReflection.id);
  assert.equal(reflections[0].body, '旧版本写下的原文 legacyarchiveword 一字不改。');
  assert.equal(reflections[0].createdAt, oldReflection.createdAt);
  assert.equal(reflections[0].updatedAt, oldReflection.updatedAt);
  assert.equal(reflections[0].archivedAt, null, 'old rows default to active');
  assert.equal(reflections[0].anchorCount, 0);
  assert.deepEqual(reflections[0].dimensions.map((d) => d.name), ['旧标签']);
  const migrated = new DatabaseSync(path.join(importedDir, 'modules', 'reflection.db'), { readOnly: true });
  try {
    assert.deepEqual(migrated.prepare('PRAGMA table_info(reflections)').all().map((c) => c.name).filter((n) => n === 'archived_at'), ['archived_at']);
    assert.deepEqual(migrated.prepare('PRAGMA table_info(anchors)').all().map((c) => c.name).filter((n) => n === 'archived_at'), ['archived_at']);
  } finally {
    migrated.close();
  }
  const migratedCore = new DatabaseSync(path.join(importedDir, 'core.db'), { readOnly: true });
  try {
    assert.deepEqual(
      migratedCore.prepare('SELECT version FROM module_migrations WHERE module_id = ? ORDER BY version').all('reflection').map((r) => r.version),
      [1, 2, 3, 4, 5, 6, 7, 8],
    );
  } finally {
    migratedCore.close();
  }
  const overview = ok(await api(target, token, 'GET', '/overview'));
  assert.deepEqual(overview.current, { reflections: 1, anchors: 0, unboundAnchors: 0, statuses: statuses(0, 0, 0, 0) });
  assert.deepEqual(overview.period, { newReflections: 1, newAnchors: 0, statusChangedAnchors: 0 });
  assert.deepEqual(overview.archived, { reflections: 0, anchors: 0 });
  const hits = ok(await api(target, token, 'GET', '/search?q=legacyarchiveword')).results;
  assert.equal(hits.length, 1);
  assert.equal(hits[0].kind, 'reflection');
  assert.equal(hits[0].id, oldReflection.id);
});

test('P5 backup: archived state, versions, status and filtered search survive a restore into a fresh data directory', async (t) => {
  const { runtime, token } = await setupWorkspace(t, 'P5备份恢复验收');
  const rActive = await createReflection(runtime, token, '备份里的活跃反思 kestrelnote。');
  const rArchived = await createReflection(runtime, token, '备份时已归档的反思 kestrelarchive。');
  const aActive = await createBoundAnchor(runtime, token, rActive.id, '活跃锚点最初版本 kestrelactive。');
  const aFollow = await createBoundAnchor(runtime, token, rArchived.id, '来源归档而自身活跃 kestreldependent。');
  const aFree = await createUnboundAnchor(runtime, token, '备份时已归档的未关联锚点 kestrelgone。');
  const edited = ok(await api(runtime, token, 'PATCH', `/anchors/${aActive.id}`, { body: '活跃锚点更新后的当前版本 kestrelactive。' })).anchor;
  assert.equal(edited.versionNo, 2);
  await changeStatus(runtime, token, aActive.id, '已确认');
  await changeStatus(runtime, token, aFree.id, '已放弃');
  await archive(runtime, token, 'reflections', rArchived.id, true);
  await archive(runtime, token, 'anchors', aFree.id, true);

  const expectedReflection = ok(await api(runtime, token, 'GET', `/reflections/${rActive.id}`)).reflection;
  const expectedArchivedReflection = ok(await api(runtime, token, 'GET', `/reflections/${rArchived.id}`)).reflection;
  const expectedAnchorDetail = ok(await api(runtime, token, 'GET', `/anchors/${aActive.id}`));
  const expectedFollow = ok(await api(runtime, token, 'GET', `/anchors/${aFollow.id}`)).anchor;
  const expectedArchivedAnchor = ok(await api(runtime, token, 'GET', `/anchors/${aFree.id}`)).anchor;
  const expectedOverview = ok(await api(runtime, token, 'GET', '/overview'));
  assert.deepEqual(expectedOverview.current, { reflections: 1, anchors: 2, unboundAnchors: 0, statuses: statuses(1, 0, 1, 0) });
  assert.deepEqual(expectedOverview.period, { newReflections: 1, newAnchors: 2, statusChangedAnchors: 1 });
  assert.deepEqual(expectedOverview.archived, { reflections: 1, anchors: 1 });
  const expectedHits = async (query) => ok(await api(runtime, token, 'GET', `/search?q=${query}`)).results;
  assert.deepEqual(await expectedHits('kestrelarchive'), []);
  assert.deepEqual(await expectedHits('kestrelgone'), []);
  const hitsBefore = await expectedHits('kestrelactive');
  assert.equal(hitsBefore.length, 1);
  assert.equal(hitsBefore[0].id, aActive.id);
  assert.equal((await expectedHits('kestreldependent'))[0].sourceArchived, true);

  const backup = ok(await request(runtime, '/api/v1/backups', { method: 'POST', token }), 201).backup;
  const downloaded = await request(runtime, `/api/v1/backups/${backup.filename}/download`, { token });
  assert.equal(downloaded.status, 200, downloaded.text);

  const targetDir = tempDataDir(t);
  copyModule(targetDir);
  const target = await start(t, targetDir);
  const temporaryToken = await setup(target, '临时恢复账号');
  const restored = ok(await request(target, '/api/v1/restore', { method: 'POST', token: temporaryToken, raw: downloaded.bytes }));
  assert.equal(restored.restored, true);
  assert.equal(restored.reloginRequired, true);
  const restoredToken = await login(target, 'P5备份恢复验收');
  const active = ok(await api(target, restoredToken, 'GET', '/reflections')).reflections;
  assert.deepEqual(active, [expectedReflection]);
  const archivedList = ok(await api(target, restoredToken, 'GET', '/reflections?archived=true')).reflections;
  assert.deepEqual(archivedList, [expectedArchivedReflection]);
  const activeAnchors = ok(await api(target, restoredToken, 'GET', '/anchors')).anchors;
  assert.deepEqual(activeAnchors.map((a) => a.id).sort(), [aActive.id, aFollow.id].sort());
  assert.deepEqual(activeAnchors.find((a) => a.id === aFollow.id), expectedFollow);
  assert.equal(activeAnchors.find((a) => a.id === aFollow.id).sourceArchived, true);
  assert.deepEqual(ok(await api(target, restoredToken, 'GET', '/anchors?archived=true')).anchors, [expectedArchivedAnchor]);
  const restoredDetail = ok(await api(target, restoredToken, 'GET', `/anchors/${aActive.id}`));
  assert.deepEqual(restoredDetail, expectedAnchorDetail);
  assert.equal(restoredDetail.anchor.versionNo, 2);
  assert.equal(restoredDetail.anchor.status, '已确认');
  assert.ok(restoredDetail.anchor.archivedAt === null);
  assert.deepEqual(restoredDetail.versions.map((v) => [v.versionNo, v.current, v.body]), [
    [2, true, '活跃锚点更新后的当前版本 kestrelactive。'],
    [1, false, '活跃锚点最初版本 kestrelactive。'],
  ]);
  assert.deepEqual(ok(await api(target, restoredToken, 'GET', '/overview')), expectedOverview);
  assert.deepEqual(ok(await api(target, restoredToken, 'GET', '/search?q=kestrelarchive')).results, []);
  assert.deepEqual(ok(await api(target, restoredToken, 'GET', '/search?q=kestrelgone')).results, []);
  assert.deepEqual(ok(await api(target, restoredToken, 'GET', '/search?q=kestrelactive')).results, hitsBefore);
  const followHits = ok(await api(target, restoredToken, 'GET', '/search?q=kestreldependent')).results;
  assert.equal(followHits.length, 1);
  assert.equal(followHits[0].sourceArchived, true);
  assert.ok(followHits[0].updatedAt);

  const raw = new DatabaseSync(path.join(targetDir, 'modules', 'reflection.db'), { readOnly: true });
  try {
    assert.equal(raw.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(raw.prepare('SELECT archived_at FROM reflections WHERE id = ?').get(rArchived.id).archived_at, expectedArchivedReflection.archivedAt);
    assert.equal(raw.prepare('SELECT archived_at FROM anchors WHERE id = ?').get(aFree.id).archived_at, expectedArchivedAnchor.archivedAt);
  } finally {
    raw.close();
  }
});
