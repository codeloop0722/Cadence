import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { unzipSync } from 'fflate';
import { startCadenceHost } from '../packages/kernel/src/app.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULE_SOURCE = path.join(ROOT, 'modules', 'reflection');
const PREFIX = '/api/v1/m/reflection';
const PASSWORD = 'node4 reflection acceptance passphrase';
const quietLogger = { debug() {}, info() {}, warn() {}, error(...args) { console.error('module error', ...args); } };
const cleanup = new WeakMap();

function tempDataDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cadence-node4-'));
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

function copyReflection(dataDir) {
  const target = path.join(dataDir, 'modules', 'reflection');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(MODULE_SOURCE, target, { recursive: true });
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

async function createDimension(runtime, token, name) {
  return ok(await api(runtime, token, 'POST', '/dimensions', { name }), 201).dimension;
}

async function listReflections(runtime, token, query = '') {
  return ok(await api(runtime, token, 'GET', `/reflections${query}`)).reflections;
}

async function listDimensions(runtime, token) {
  return ok(await api(runtime, token, 'GET', '/dimensions')).dimensions;
}

test('reflection P1: real module lifecycle, original text, dimensions, filters and edits', async (t) => {
  const dataDir = tempDataDir(t);
  copyReflection(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, '节点四验收');

  ok(await api(runtime, null, 'GET', '/reflections'), 401);
  const listed = ok(await request(runtime, '/api/v1/modules', { token }));
  assert.equal(listed.modules.find((item) => item.id === 'reflection').state, 'discovered');
  ok(await api(runtime, token, 'GET', '/reflections'), 404);

  await enableReflection(runtime, token);
  const slots = ok(await request(runtime, '/api/v1/slots', { token })).slots;
  assert.deepEqual(
    slots.filter((slot) => slot.moduleId === 'reflection').map((slot) => slot.slot).sort(),
    ['nav.primary', 'page.reflection'],
  );
  assert.deepEqual(await listReflections(runtime, token), []);
  assert.deepEqual(await listDimensions(runtime, token), []);

  const work = await createDimension(runtime, token, 'Work');
  assert.equal(work.name, 'Work');
  assert.equal(work.reflectionCount, 0);
  assert.equal((await api(runtime, token, 'POST', '/dimensions', { name: '  work ' })).status, 409);
  assert.equal(ok(await api(runtime, token, 'POST', '/dimensions', { name: '学习' }), 201).dimension.name, '学习');

  const original = '\n第一行保留缩进\n第二行，写成我自己的话。  ';
  const first = await createReflection(runtime, token, original, {
    dimensionIds: [work.id],
    newDimensionNames: ['成长', ' 成长 ', '阅读'],
  });
  assert.equal(first.body, original);
  assert.equal(first.dimensions.length, 3);
  assert.ok(first.dimensions.some((item) => item.id === work.id));
  assert.equal(first.createdAt, first.updatedAt);
  await new Promise((resolve) => setTimeout(resolve, 8));

  const second = await createReflection(runtime, token, '第二段反思', {
    newDimensionNames: ['成长', '阅读'],
  });
  const growth = first.dimensions.find((item) => item.name === '成长');
  assert.deepEqual(second.dimensions.map((item) => item.name).sort(), ['成长', '阅读'].sort());
  assert.equal(second.dimensions.find((item) => item.name === '成长').id, growth.id);
  assert.notEqual(second.id, first.id);
  assert.deepEqual((await listReflections(runtime, token)).map((item) => item.id), [second.id, first.id]);
  assert.deepEqual((await listReflections(runtime, token, `?dimensionId=${growth.id}`)).map((item) => item.id), [second.id, first.id]);
  assert.deepEqual(
    Object.fromEntries((await listDimensions(runtime, token)).map((item) => [item.name, item.reflectionCount])),
    { Work: 1, 成长: 2, 学习: 0, 阅读: 2 },
  );

  const edited = ok(await api(runtime, token, 'PATCH', `/reflections/${first.id}`, {
    newDimensionNames: ['新标签'],
  })).reflection;
  assert.equal(edited.body, original, 'an edit without body must keep the exact original body');
  assert.deepEqual(edited.dimensions.map((item) => item.name), ['新标签']);
  assert.equal(ok(await api(runtime, token, 'GET', `/reflections/${first.id}`)).reflection.body, original);

  const bodyOnly = ok(await api(runtime, token, 'PATCH', `/reflections/${first.id}`, {
    body: '只修改正文，不提交维度字段。',
  })).reflection;
  assert.equal(bodyOnly.body, '只修改正文，不提交维度字段。');
  assert.deepEqual(bodyOnly.dimensions.map((item) => item.name), ['新标签']);
  const learning = (await listDimensions(runtime, token)).find((item) => item.name === '学习');
  const reading = (await listDimensions(runtime, token)).find((item) => item.name === '阅读');
  const both = ok(await api(runtime, token, 'PATCH', `/reflections/${first.id}`, {
    body: '最终的正文',
    dimensionIds: [learning.id],
    newDimensionNames: ['阅读'],
  })).reflection;
  assert.equal(both.body, '最终的正文');
  assert.deepEqual(both.dimensions.map((item) => item.name).sort(), ['学习', '阅读'].sort());
  assert.ok(both.dimensions.some((item) => item.id === reading.id), 'new name must reuse the existing dimension');
  assert.deepEqual((await listReflections(runtime, token, `?dimensionId=${learning.id}`)).map((item) => item.id), [first.id]);
  assert.deepEqual((await listReflections(runtime, token, `?dimensionId=${reading.id}`)).map((item) => item.id), [second.id, first.id]);
  assert.equal((await api(runtime, token, 'GET', `/reflections/${second.id}`)).body.reflection.body, '第二段反思');

  for (const bad of [
    { body: '' },
    { body: '   \n\t ' },
    { body: 'x'.repeat(10_001) },
    { body: 'ok', dimensionIds: 'not-an-array' },
    { body: 'ok', newDimensionNames: [42] },
    { body: 'ok', user_id: 'forged-owner' },
  ]) {
    const response = await api(runtime, token, 'POST', '/reflections', bad);
    assert.equal(response.status, 400, response.text);
  }
  assert.equal((await api(runtime, token, 'POST', '/reflections', { body: 'ok', newDimensionNames: [' '] })).status, 400);
  assert.equal((await api(runtime, token, 'PATCH', `/reflections/${first.id}`, {})).status, 400);
  assert.equal((await api(runtime, token, 'PATCH', `/reflections/${first.id}`, { body: null })).status, 400);
  assert.equal((await api(runtime, token, 'POST', '/dimensions', { name: 'a'.repeat(41) })).status, 400);
  assert.equal((await api(runtime, token, 'POST', '/dimensions', { name: 'a\nb' })).status, 400);
  assert.equal((await api(runtime, token, 'POST', '/dimensions', {})).status, 400);
  assert.equal(ok(await api(runtime, token, 'GET', `/reflections/${first.id}`)).reflection.body, '最终的正文');

  const renamed = ok(await api(runtime, token, 'PATCH', `/dimensions/${learning.id}`, { name: '学习笔记' })).dimension;
  assert.equal(renamed.name, '学习笔记');
  assert.equal(renamed.reflectionCount, 1);
  assert.deepEqual(ok(await api(runtime, token, 'GET', `/reflections/${first.id}`)).reflection.dimensions.map((item) => item.name).sort(), ['学习笔记', '阅读'].sort());
  assert.equal((await api(runtime, token, 'PATCH', `/dimensions/${reading.id}`, { name: '学习笔记' })).status, 409);
  assert.equal((await api(runtime, token, 'PATCH', `/dimensions/${learning.id}`, { name: ' ' })).status, 400);
  assert.equal((await api(runtime, token, 'PATCH', '/dimensions/not-here', { name: '无效' })).status, 404);
  assert.equal((await api(runtime, token, 'POST', '/dimensions', { name: '学习' })).status, 201, 'old name is free after rename');

  ok(await api(runtime, token, 'DELETE', `/dimensions/${reading.id}`));
  assert.deepEqual(ok(await api(runtime, token, 'GET', `/reflections/${first.id}`)).reflection.dimensions.map((item) => item.name), ['学习笔记']);
  assert.deepEqual((await listReflections(runtime, token)).length, 2);
  assert.equal((await api(runtime, token, 'GET', `/reflections?dimensionId=${reading.id}`)).status, 404);
  ok(await api(runtime, token, 'DELETE', `/dimensions/${learning.id}`));
  assert.equal(ok(await api(runtime, token, 'GET', `/reflections/${first.id}`)).reflection.body, '最终的正文');
  assert.equal((await api(runtime, token, 'DELETE', `/dimensions/${learning.id}`)).status, 404);
  ok(await api(runtime, token, 'DELETE', `/dimensions/${growth.id}`));
  assert.deepEqual(ok(await api(runtime, token, 'GET', `/reflections/${second.id}`)).reflection.dimensions, []);
  ok(await api(runtime, token, 'DELETE', `/reflections/${second.id}`));
  assert.equal((await api(runtime, token, 'GET', `/reflections/${second.id}`)).status, 404);
  assert.equal((await api(runtime, token, 'DELETE', `/reflections/${second.id}`)).status, 404);
  assert.equal((await listReflections(runtime, token)).length, 1);

  // The UI-facing lifecycle is the real module one; data survives disable/enable.
  const dbPath = path.join(dataDir, 'modules', 'reflection.db');
  let db = new DatabaseSync(dbPath, { readOnly: true });
  assert.deepEqual(
    db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((row) => row.name),
    [
      'anchor_versions', 'anchors', 'dimensions', 'reflection_dimensions', 'reflections',
      // FTS5's virtual table plus the five shadow tables it owns. These belong
      // to the module database and must never appear in core.db.
      'reflection_search', 'reflection_search_config', 'reflection_search_content',
      'reflection_search_data', 'reflection_search_docsize', 'reflection_search_idx',
    ].sort(),
  );
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM reflections').get().n, 1);
  db.close();
  const coreDb = new DatabaseSync(path.join(dataDir, 'core.db'), { readOnly: true });
  assert.equal(coreDb.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('reflections','dimensions','reflection_dimensions','anchors','anchor_versions') OR name LIKE 'reflection_search%'").get().n, 0);
  assert.equal(coreDb.prepare("SELECT COUNT(*) AS n FROM module_migrations WHERE module_id='reflection' AND version=1").get().n, 1);
  coreDb.close();

  ok(await request(runtime, '/api/v1/modules/reflection/disable', { method: 'POST', token }));
  assert.equal((await api(runtime, token, 'GET', '/reflections')).status, 404);
  assert.equal(ok(await request(runtime, '/api/v1/slots', { token })).slots.filter((slot) => slot.moduleId === 'reflection').length, 0);
  db = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM reflections').get().n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM dimensions').get().n, 3);
  db.close();
  ok(await request(runtime, '/api/v1/modules/reflection/enable', { method: 'POST', token }));
  assert.equal(ok(await api(runtime, token, 'GET', `/reflections/${first.id}`)).reflection.body, '最终的正文');
  ok(await request(runtime, '/api/v1/modules/reflection/uninstall', { method: 'POST', token }));
  assert.equal((await api(runtime, token, 'GET', '/reflections')).status, 404);
  db = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM reflections').get().n, 1);
  db.close();
});

test('reflection P1: ownership, input isolation and rollback of multi-table edits', async (t) => {
  const dataDir = tempDataDir(t);
  copyReflection(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, '节点四归属验收');
  await enableReflection(runtime, token);
  const mine = await createReflection(runtime, token, '属于当前账号的反思', { newDimensionNames: ['自己的维度'] });
  const ownDimension = mine.dimensions[0];

  // Seed a different user's private rows in the module DB only for this ownership test.
  const db = new DatabaseSync(path.join(dataDir, 'modules', 'reflection.db'));
  const stamp = new Date().toISOString();
  db.prepare('INSERT INTO dimensions (id, user_id, name, created_at, updated_at) VALUES (?,?,?,?,?)')
    .run('foreign-dim', 'another-user', '别人的维度', stamp, stamp);
  db.prepare('INSERT INTO reflections (id, user_id, body, created_at, updated_at) VALUES (?,?,?,?,?)')
    .run('foreign-reflection', 'another-user', '别人的反思正文', stamp, stamp);
  db.prepare('INSERT INTO reflection_dimensions (reflection_id, dimension_id, user_id) VALUES (?,?,?)')
    .run('foreign-reflection', 'foreign-dim', 'another-user');
  db.close();

  const listed = await listReflections(runtime, token);
  assert.deepEqual(listed.map((item) => item.id), [mine.id]);
  assert.deepEqual((await listDimensions(runtime, token)).map((item) => item.id), [ownDimension.id]);
  assert.equal((await api(runtime, token, 'GET', '/reflections/foreign-reflection')).status, 404);
  assert.equal((await api(runtime, token, 'PATCH', '/reflections/foreign-reflection', { body: '被越权修改' })).status, 404);
  assert.equal((await api(runtime, token, 'DELETE', '/reflections/foreign-reflection')).status, 404);
  assert.equal((await api(runtime, token, 'GET', '/reflections?dimensionId=foreign-dim')).status, 404);
  assert.equal((await api(runtime, token, 'PATCH', '/dimensions/foreign-dim', { name: '被越权改名' })).status, 404);
  assert.equal((await api(runtime, token, 'DELETE', '/dimensions/foreign-dim')).status, 404);
  assert.equal((await api(runtime, token, 'POST', '/reflections', {
    body: '不能引用别人的维度',
    dimensionIds: ['foreign-dim'],
    newDimensionNames: ['不应该被创建'],
  })).status, 404);
  assert.equal((await listDimensions(runtime, token)).some((item) => item.name === '不应该被创建'), false);
  assert.equal((await api(runtime, token, 'POST', '/reflections', {
    body: '使用已有维度并新建名字',
    dimensionIds: ['foreign-dim'],
    newDimensionNames: ['先验证所有已有维度'],
  })).status, 404);
  assert.equal((await api(runtime, token, 'POST', '/reflections', {
    body: '即使已有维度是自己的，也不能接受别人的 id',
    dimensionIds: [ownDimension.id, 'foreign-dim'],
    newDimensionNames: ['仍不应创建'],
  })).status, 404);
  assert.equal((await listDimensions(runtime, token)).some((item) => item.name === '仍不应创建'), false);

  const manyNames = Array.from({ length: 32 }, (_, index) => `回滚维度${String(index).padStart(2, '0')}`);
  const beforeDimensions = await listDimensions(runtime, token);
  const patchTooMany = await api(runtime, token, 'PATCH', `/reflections/${mine.id}`, {
    body: '这次修改应整体回滚',
    dimensionIds: [ownDimension.id],
    newDimensionNames: manyNames,
  });
  assert.equal(patchTooMany.status, 400, patchTooMany.text);
  assert.equal(patchTooMany.body.error.code, 'REFLECTION_DIMENSIONS_TOO_MANY');
  assert.equal(ok(await api(runtime, token, 'GET', `/reflections/${mine.id}`)).reflection.body, '属于当前账号的反思');
  assert.deepEqual(ok(await api(runtime, token, 'GET', `/reflections/${mine.id}`)).reflection.dimensions, [{ id: ownDimension.id, name: '自己的维度' }]);
  assert.deepEqual(await listDimensions(runtime, token), beforeDimensions);

  const createTooMany = await api(runtime, token, 'POST', '/reflections', {
    body: '整条新建与维度创建都回滚',
    dimensionIds: [ownDimension.id],
    newDimensionNames: manyNames,
  });
  assert.equal(createTooMany.status, 400, createTooMany.text);
  assert.equal(createTooMany.body.error.code, 'REFLECTION_DIMENSIONS_TOO_MANY');
  assert.deepEqual((await listReflections(runtime, token)).map((item) => item.id), [mine.id]);
  assert.deepEqual(await listDimensions(runtime, token), beforeDimensions);
  assert.equal((await api(runtime, token, 'POST', '/dimensions', { name: '不应创建', user_id: 'forged' })).status, 400);
  assert.equal((await api(runtime, token, 'PATCH', `/reflections/${mine.id}`, { newDimensionNames: [' ', '合法'] })).status, 400);
  assert.equal((await listDimensions(runtime, token)).some((item) => item.name === '合法'), false);
  assert.equal((await api(runtime, token, 'POST', '/reflections', { body: 'ok', dimensionIds: Array.from({ length: 33 }, (_, index) => `id-${index}`) })).status, 400);

  // The directly inserted foreign row is evidence the checks did not mutate it.
  const check = new DatabaseSync(path.join(dataDir, 'modules', 'reflection.db'), { readOnly: true });
  assert.equal(check.prepare('SELECT body FROM reflections WHERE id=?').get('foreign-reflection').body, '别人的反思正文');
  assert.equal(check.prepare('SELECT name FROM dimensions WHERE id=?').get('foreign-dim').name, '别人的维度');
  assert.equal(check.prepare('SELECT COUNT(*) AS n FROM reflections').get().n, 2);
  check.close();
});

test('reflection P1: backup imported under a fresh data directory keeps the same list and workflow', async (t) => {
  const sourceDir = tempDataDir(t);
  const targetDir = tempDataDir(t);
  copyReflection(sourceDir);
  const source = await start(t, sourceDir);
  const sourceToken = await setup(source, '导入前的账号');
  await enableReflection(source, sourceToken);

  const keep = await createReflection(source, sourceToken, '会出现在导入后的列表里。\n原文保留。', {
    newDimensionNames: ['复盘', '阅读'],
  });
  await new Promise((resolve) => setTimeout(resolve, 8));
  const deleted = await createReflection(source, sourceToken, '这份草稿在备份前删除', { newDimensionNames: ['草稿'] });
  const changed = await createReflection(source, sourceToken, '备份前已经改过的正文', { newDimensionNames: ['复盘'] });
  await new Promise((resolve) => setTimeout(resolve, 8));
  const reading = (await listDimensions(source, sourceToken)).find((item) => item.name === '阅读');
  const growth = (await listDimensions(source, sourceToken)).find((item) => item.name === '复盘');
  ok(await api(source, sourceToken, 'PATCH', `/reflections/${keep.id}`, {
    body: '会出现在导入后的列表里。\n原文保留。\n这是编辑后的版本。',
    dimensionIds: [growth.id, reading.id],
    newDimensionNames: [],
  }));
  ok(await api(source, sourceToken, 'DELETE', `/reflections/${deleted.id}`));
  ok(await api(source, sourceToken, 'DELETE', `/dimensions/${(await listDimensions(source, sourceToken)).find((item) => item.name === '草稿').id}`));
  assert.deepEqual((await listReflections(source, sourceToken)).map((item) => item.id), [changed.id, keep.id]);

  const expectedReflections = await listReflections(source, sourceToken);
  const expectedDimensions = await listDimensions(source, sourceToken);
  const expectedReading = await listReflections(source, sourceToken, `?dimensionId=${reading.id}`);
  const created = await request(source, '/api/v1/backups', { method: 'POST', token: sourceToken });
  assert.equal(created.status, 201, created.text);
  const downloaded = await request(source, `/api/v1/backups/${created.body.backup.filename}/download`, { token: sourceToken });
  assert.equal(downloaded.status, 200);
  const zipEntries = Object.keys(unzipSync(downloaded.bytes));
  assert.ok(zipEntries.includes('core.db'));
  assert.ok(zipEntries.includes('modules/reflection.db'));

  // Anything written after the snapshot must not leak into the imported copy.
  await new Promise((resolve) => setTimeout(resolve, 8));
  await createReflection(source, sourceToken, '备份以后才写的，不应被导入', { newDimensionNames: ['备份后'] });
  await source.close();

  copyReflection(targetDir);
  const target = await start(t, targetDir);
  const targetSetupToken = await setup(target, '临时恢复接收账号');
  assert.equal((await request(target, '/api/v1/restore', { method: 'POST', body: {} })).status, 401);
  const restored = await request(target, '/api/v1/restore', {
    method: 'POST',
    token: targetSetupToken,
    raw: downloaded.bytes,
  });
  assert.equal(restored.status, 200, restored.text);
  assert.equal(restored.body.restored, true);
  assert.equal(restored.body.reloginRequired, true);
  assert.equal(restored.body.orphaned.length, 0);
  assert.equal((await request(target, '/api/v1/auth/me', { token: targetSetupToken })).status, 401);
  assert.equal((await api(target, targetSetupToken, 'GET', '/reflections')).status, 401);
  const importedToken = await login(target, '导入前的账号');
  assert.notEqual(importedToken, sourceToken);
  assert.deepEqual(await listReflections(target, importedToken), expectedReflections);
  assert.deepEqual(await listDimensions(target, importedToken), expectedDimensions);
  assert.deepEqual(await listReflections(target, importedToken, `?dimensionId=${reading.id}`), expectedReading);
  const importedSlots = ok(await request(target, '/api/v1/slots', { token: importedToken })).slots;
  assert.deepEqual(importedSlots.filter((slot) => slot.moduleId === 'reflection').map((slot) => slot.slot).sort(), ['nav.primary', 'page.reflection']);
  const importedModules = ok(await request(target, '/api/v1/modules', { token: importedToken }));
  assert.equal(importedModules.modules.find((item) => item.id === 'reflection').state, 'enabled');
  assert.equal(importedModules.enabledCount, 1);

  // The imported copy is a live module, not a frozen list: edit/filter/delete still work.
  const retainedReading = expectedDimensions.find((item) => item.name === '阅读');
  const edited = ok(await api(target, importedToken, 'PATCH', `/reflections/${keep.id}`, {
    body: '导入后继续编辑并保留原文。',
    dimensionIds: [retainedReading.id],
    newDimensionNames: [],
  })).reflection;
  assert.equal(edited.body, '导入后继续编辑并保留原文。');
  assert.deepEqual(edited.dimensions.map((item) => item.name), ['阅读']);
  assert.deepEqual((await listReflections(target, importedToken, `?dimensionId=${retainedReading.id}`)).map((item) => item.id), [keep.id]);
  ok(await api(target, importedToken, 'DELETE', `/reflections/${changed.id}`));
  assert.deepEqual((await listReflections(target, importedToken)).map((item) => item.id), [keep.id]);
  ok(await request(target, '/api/v1/modules/reflection/disable', { method: 'POST', token: importedToken }));
  assert.equal((await api(target, importedToken, 'GET', '/reflections')).status, 404);
});
