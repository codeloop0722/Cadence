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
const LEGACY_P1_SOURCE = path.join(ROOT, 'tests', 'fixtures', 'reflection-p1');
const PREFIX = '/api/v1/m/reflection';
const PASSWORD = 'node6 reflection P3 acceptance passphrase';
const quietLogger = { debug() {}, info() {}, warn() {}, error(...args) { console.error('module error', ...args); } };
const cleanup = new WeakMap();
const delay = (ms = 8) => new Promise((resolve) => setTimeout(resolve, ms));

function tempDataDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cadence-node6-'));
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
  return ok(await api(runtime, token, 'POST', '/reflections', { body, ...extra }), 201).reflection;
}

async function listReflections(runtime, token, query = '') {
  return ok(await api(runtime, token, 'GET', `/reflections${query}`)).reflections;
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

async function changeStatus(runtime, token, id, status) {
  return ok(await api(runtime, token, 'PATCH', `/anchors/${id}/status`, { status })).anchor;
}

async function listAnchors(runtime, token, query = '') {
  return ok(await api(runtime, token, 'GET', `/anchors${query}`)).anchors;
}

async function anchorDetail(runtime, token, id) {
  return ok(await api(runtime, token, 'GET', `/anchors/${id}`));
}

async function search(runtime, token, query) {
  return ok(await api(runtime, token, 'GET', `/search?q=${encodeURIComponent(query)}`));
}

async function makeLegacyP2Source(t) {
  const source = path.join(tempDataDir(t), 'reflection-p2-source');
  fs.cpSync(LEGACY_P1_SOURCE, source, { recursive: true });
  const manifestPath = path.join(source, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.version = '1.1.0';
  manifest.migrations.push('002_anchors.sql');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  fs.copyFileSync(
    path.join(MODULE_SOURCE, 'migrations', '002_anchors.sql'),
    path.join(source, 'migrations', '002_anchors.sql'),
  );
  return source;
}

test('P3 status: manual transitions keep their own time, leave text and versions untouched, and filter by owned reflection', async (t) => {
  const dataDir = tempDataDir(t);
  copyModule(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, 'P3状态验收');
  await enableReflection(runtime, token);

  ok(await api(runtime, null, 'GET', '/search?q=任何内容'), 401);
  const reflectionA = await createReflection(runtime, token, '状态测试的反思甲。', {
    newDimensionNames: ['状态维度'],
  });
  const reflectionB = await createReflection(runtime, token, '状态测试的反思乙。');
  assert.equal(reflectionA.anchorCount, 0);
  const first = await createAnchor(runtime, token, reflectionA.id, '\n第一版锚点原文。\n  保留缩进。 ');
  await delay();
  const second = await createAnchor(runtime, token, reflectionA.id, '同一反思的第二枚锚点。');

  assert.equal(first.status, '未验证');
  assert.equal(first.statusChangedAt, null);
  assert.equal(first.updatedAt, first.createdAt);
  assert.equal(first.versionNo, 1);
  assert.equal((await anchorDetail(runtime, token, first.id)).versions.length, 1);
  const withAnchors = await listReflections(runtime, token);
  assert.equal(withAnchors.find((item) => item.id === reflectionA.id).anchorCount, 2);
  assert.equal(withAnchors.find((item) => item.id === reflectionB.id).anchorCount, 0);
  assert.deepEqual((await listAnchors(runtime, token)).map((item) => item.id), [second.id, first.id]);
  assert.deepEqual(
    (await listAnchors(runtime, token, `?reflectionId=${encodeURIComponent(reflectionA.id)}`)).map((item) => item.id),
    [second.id, first.id],
  );
  assert.deepEqual(await listAnchors(runtime, token, `?reflectionId=${encodeURIComponent(reflectionB.id)}`), []);
  for (const query of ['?reflectionId=', '?reflectionId=missing-reflection', '?reflectionId=foreign-reflection']) {
    const response = await api(runtime, token, 'GET', `/anchors${query}`);
    assert.equal(response.status, query.includes('missing') ? 404 : query.includes('foreign') ? 404 : 400, response.text);
  }

  const originalDetail = await anchorDetail(runtime, token, first.id);
  const original = originalDetail.anchor;
  const beforeStatus = await anchorDetail(runtime, token, first.id);
  const verifying = await changeStatus(runtime, token, first.id, '验证中');
  assert.equal(verifying.status, '验证中');
  assert.ok(verifying.statusChangedAt);
  assert.ok(Date.parse(verifying.statusChangedAt) >= Date.parse(first.createdAt));
  assert.equal(verifying.updatedAt, original.updatedAt, 'status never changes the version edit time');
  assert.equal(verifying.createdAt, original.createdAt);
  assert.equal(verifying.versionNo, 1);
  assert.equal(verifying.body, original.body);
  assert.equal(verifying.reflectionId, reflectionA.id);
  assert.deepEqual((await anchorDetail(runtime, token, first.id)).versions, beforeStatus.versions);
  await delay();
  const same = await changeStatus(runtime, token, first.id, '验证中');
  assert.equal(same.statusChangedAt, verifying.statusChangedAt, 'the same state is a true no-op');
  assert.equal(same.updatedAt, original.updatedAt);

  let previousTime = verifying.statusChangedAt;
  for (const next of ['已确认', '已放弃', '未验证', '已确认']) {
    await delay();
    const changed = await changeStatus(runtime, token, first.id, next);
    assert.equal(changed.status, next);
    assert.ok(changed.statusChangedAt > previousTime, `${next} records a later manual-change time`);
    assert.equal(changed.updatedAt, original.updatedAt);
    assert.equal(changed.versionNo, 1);
    assert.equal(changed.body, original.body);
    previousTime = changed.statusChangedAt;
  }
  assert.equal((await anchorDetail(runtime, token, first.id)).versions.length, 1);

  for (const [body, status, code] of [
    [{ status: '完成' }, 400, 'ANCHOR_STATUS_INVALID'],
    [{ status: '' }, 400, 'ANCHOR_STATUS_INVALID'],
    [{ status: null }, 400, 'ANCHOR_STATUS_INVALID'],
    [{ status: 1 }, 400, 'ANCHOR_STATUS_INVALID'],
    [{}, 400, 'ANCHOR_STATUS_INVALID'],
    [null, 400, 'INVALID_BODY'],
    [{ status: '已放弃', body: '不要顺便改正文' }, 400, 'FIELD_NOT_SUPPORTED'],
    [{ status: '已放弃', updated_at: '2000-01-01T00:00:00.000Z' }, 400, 'FIELD_NOT_SUPPORTED'],
    [{ status: '已放弃', user_id: 'forged-owner' }, 400, 'FIELD_NOT_SUPPORTED'],
  ]) {
    const response = await api(runtime, token, 'PATCH', `/anchors/${first.id}/status`, body);
    assert.equal(response.status, status, response.text);
    assert.equal(response.body.error.code, code);
  }
  const afterRejected = await anchorDetail(runtime, token, first.id);
  assert.equal(afterRejected.anchor.status, '已确认');
  assert.equal(afterRejected.anchor.statusChangedAt, previousTime);
  assert.equal(afterRejected.versions.length, 1);

  const confirmingTime = previousTime;
  await delay();
  const edited = await editAnchor(runtime, token, first.id, '第二版锚点正文。\n状态不应被编辑重置。');
  assert.equal(edited.versionNo, 2);
  assert.equal(edited.status, '已确认', 'a text edit keeps the manual status');
  assert.equal(edited.statusChangedAt, confirmingTime, 'a text edit does not touch status time');
  assert.ok(edited.updatedAt > original.updatedAt);
  assert.equal((await anchorDetail(runtime, token, first.id)).versions.length, 2);
  await delay();
  const released = await changeStatus(runtime, token, first.id, '已放弃');
  assert.ok(released.statusChangedAt > confirmingTime);
  assert.equal(released.updatedAt, edited.updatedAt, 'a status edit after a text edit leaves that edit time alone');
  assert.deepEqual(released.body, edited.body);
  assert.equal(released.versionNo, 2);

  // A second account's rows are not ours even if their ids are known.
  const dbPath = path.join(dataDir, 'modules', 'reflection.db');
  const raw = new DatabaseSync(dbPath);
  const stamp = new Date().toISOString();
  raw.prepare('INSERT INTO reflections (id,user_id,body,created_at,updated_at) VALUES (?,?,?,?,?)')
    .run('foreign-reflection', 'another-user', '别人的秘密反思：不可搜不可改。', stamp, stamp);
  raw.prepare('INSERT INTO anchors (id,user_id,reflection_id,current_version_no,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .run('foreign-anchor', 'another-user', 'foreign-reflection', 1, stamp, stamp);
  raw.prepare('INSERT INTO anchor_versions (anchor_id,version_no,user_id,body,created_at) VALUES (?,?,?,?,?)')
    .run('foreign-anchor', 1, 'another-user', '别人的秘密锚点：不可见。', stamp);
  raw.close();
  for (const [method, suffix, body, status, code] of [
    ['PATCH', '/anchors/foreign-anchor/status', { status: '已确认' }, 404, 'ANCHOR_NOT_FOUND'],
    ['GET', '/anchors/foreign-anchor', undefined, 404, 'ANCHOR_NOT_FOUND'],
    ['GET', '/anchors?reflectionId=foreign-reflection', undefined, 404, 'REFLECTION_NOT_FOUND'],
  ]) {
    const response = await api(runtime, token, method, suffix, body);
    assert.equal(response.status, status, response.text);
    assert.equal(response.body.error.code, code);
  }
  assert.deepEqual((await listAnchors(runtime, token)).map((item) => item.id), [second.id, first.id]);

  // Deletion changes the relation count, never silently removes a bound anchor.
  assert.equal((await api(runtime, token, 'DELETE', `/reflections/${reflectionA.id}`)).status, 409);
  ok(await api(runtime, token, 'DELETE', `/anchors/${second.id}`));
  assert.equal(ok(await api(runtime, token, 'GET', `/reflections/${reflectionA.id}`)).reflection.anchorCount, 1);
  assert.deepEqual(
    (await listAnchors(runtime, token, `?reflectionId=${encodeURIComponent(reflectionA.id)}`)).map((item) => item.id),
    [first.id],
  );

  // Status survives a real module stop/start; timestamps remain identical.
  ok(await request(runtime, '/api/v1/modules/reflection/disable', { method: 'POST', token }));
  assert.equal((await api(runtime, token, 'GET', `/anchors/${first.id}/status`)).status, 404);
  await enableReflection(runtime, token);
  const persisted = (await anchorDetail(runtime, token, first.id)).anchor;
  assert.equal(persisted.status, '已放弃');
  assert.equal(persisted.statusChangedAt, released.statusChangedAt);
  assert.equal(persisted.updatedAt, edited.updatedAt);
  assert.deepEqual(persisted.reflection, original.reflection);
  const check = new DatabaseSync(dbPath, { readOnly: true });
  const foreign = check.prepare('SELECT status, status_changed_at FROM anchors WHERE id=?').get('foreign-anchor');
  assert.deepEqual({ ...foreign }, { status: '未验证', status_changed_at: null });
  check.close();

  ok(await api(runtime, token, 'DELETE', `/anchors/${first.id}`));
  assert.equal(ok(await api(runtime, token, 'GET', `/reflections/${reflectionA.id}`)).reflection.anchorCount, 0);
  ok(await api(runtime, token, 'DELETE', `/reflections/${reflectionA.id}`));
});

test('P3 search: current reflections and current anchor versions, literal substrings, short-query fallback, stable snippets', async (t) => {
  const dataDir = tempDataDir(t);
  copyModule(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, 'P3搜索验收');
  await enableReflection(runtime, token);

  const reflectionA = await createReflection(
    runtime,
    token,
    `第一段：今天在公园散步，看见一只柯基犬追着落叶跑。\nAlphaBeta 混合大小写，保持原文。\n特殊字符都只是原文：100% 专注，_draft.txt 路径 C:\\Notes，通配 *星号*，ASCII "双引号" 和 '单引号'，还有 ! 感叹号。`,
  );
  const reflectionB = await createReflection(runtime, token, '另一条反思谈日常：每天读书半小时，记录自己的节奏。');
  const longBody = `${'前面很多普通的句子，'.repeat(20)}长长的正文里藏着独特标签：星河滚烫。${'后面的内容也很多，'.repeat(20)}`;
  assert.ok([...longBody].length > 300);
  const reflectionC = await createReflection(runtime, token, longBody);

  await delay();
  const anchorOld = await createAnchor(runtime, token, reflectionA.id, '旧版独有词：琥珀旧梦只留在历史里。');
  await delay();
  const anchor = await editAnchor(runtime, token, anchorOld.id, '现在版锚点：把今天的一小步写下来，然后向光而行。');
  const verifying = await changeStatus(runtime, token, anchor.id, '验证中');
  await delay();
  const anchorOther = await createAnchor(runtime, token, reflectionB.id, '另一枚锚点的当前文字：晨光里慢慢走，不急着赶路。');
  const confirmed = await changeStatus(runtime, token, anchorOther.id, '已确认');

  const ids = (results) => results.map((item) => `${item.kind}:${item.id}`);
  for (const empty of [undefined, '', '   ', '\n\t  ']) {
    const response = empty === undefined
      ? ok(await api(runtime, token, 'GET', '/search'))
      : await search(runtime, token, empty);
    assert.deepEqual(response, { query: '', results: [] });
  }

  for (const [query, expected] of [
    ['犬', [`reflection:${reflectionA.id}`]],
    ['柯基', [`reflection:${reflectionA.id}`]],
    ['HA', [`reflection:${reflectionA.id}`]],
    ['柯基犬', [`reflection:${reflectionA.id}`]],
    ['alphabeta', [`reflection:${reflectionA.id}`]],
    ['ALPHABETA', [`reflection:${reflectionA.id}`]],
    ['向光而行', [`anchor:${anchor.id}`]],
    ['晨光里', [`anchor:${anchorOther.id}`]],
    ['  向光而行  ', [`anchor:${anchor.id}`]],
  ]) {
    const response = await search(runtime, token, query);
    assert.equal(response.query, query.trim());
    assert.deepEqual(ids(response.results), expected, `query ${JSON.stringify(query)}`);
  }

  // Only the current version is indexed. Old snapshots are still readable.
  assert.deepEqual((await search(runtime, token, '琥珀旧梦')).results, []);
  assert.deepEqual((await search(runtime, token, '旧版独有词')).results, []);
  assert.equal((await anchorDetail(runtime, token, anchor.id)).versions.length, 2);
  assert.equal((await anchorDetail(runtime, token, anchor.id)).versions[1].body, '旧版独有词：琥珀旧梦只留在历史里。');
  const anchorHit = (await search(runtime, token, '一小步写下来')).results[0];
  assert.equal(anchorHit.kind, 'anchor');
  assert.equal(anchorHit.id, anchor.id);
  assert.equal(anchorHit.reflectionId, reflectionA.id);
  assert.equal(anchorHit.versionNo, 2);
  assert.equal(anchorHit.status, verifying.status);
  assert.equal(anchorHit.statusChangedAt, verifying.statusChangedAt);
  assert.equal(anchorHit.snippet, anchor.body);
  assert.equal(anchorHit.createdAt, anchor.createdAt);
  assert.equal(anchorHit.updatedAt, verifying.updatedAt);
  const otherHit = (await search(runtime, token, '晨光里')).results[0];
  assert.equal(otherHit.status, confirmed.status);
  assert.equal(otherHit.reflectionId, reflectionB.id);
  assert.equal(otherHit.versionNo, 1);

  // Every special character is matched literally, never as SQL/FTS syntax.
  for (const literal of ['100%', '_draft', '*星号*', '"双引号"', "'单引号'", '!', '%', '_', '*', 'C:\\Notes', '100% 专注']) {
    assert.deepEqual(ids((await search(runtime, token, literal)).results), [`reflection:${reflectionA.id}`], `literal ${literal}`);
  }
  for (const noMatch of ['"不存在引号" OR 1=1 --', "' OR '1'='1", '%not-present%', '_missing_', 'NEAR(none missing)', '"*"']) {
    assert.deepEqual((await search(runtime, token, noMatch)).results, [], `no wildcard/injection for ${noMatch}`);
  }

  const long = await search(runtime, token, '星河滚烫');
  assert.deepEqual(ids(long.results), [`reflection:${reflectionC.id}`]);
  const snippet = long.results[0].snippet;
  assert.ok(snippet.includes('星河滚烫'));
  assert.ok(snippet.startsWith('…'));
  assert.ok(snippet.endsWith('…'));
  assert.ok([...snippet].length <= 122, 'bounded excerpt, not the full 300+ character body');
  assert.ok(!snippet.includes('第一段'));
  assert.ok(longBody.includes(snippet.replaceAll('…', '')), 'snippet is an exact slice of the user-written body');
  const original = await search(runtime, token, '第一段');
  assert.ok(original.results[0].snippet.startsWith('第一段'));
  assert.ok(reflectionA.body.startsWith(original.results[0].snippet.replace(/…$/, '')));
  assert.ok(original.results[0].snippet.endsWith('…'), 'a long reflection body is still excerpted, not returned whole');
  const shortBody = await search(runtime, token, '读书');
  assert.equal(shortBody.results[0].snippet, reflectionB.body, 'a short body is returned exactly, without generated text');

  // The index itself contains actual current text, and long queries really
  // execute through the FTS table rather than the substring fallback.
  const raw = new DatabaseSync(path.join(dataDir, 'modules', 'reflection.db'), { readOnly: true });
  const indexRows = raw.prepare('SELECT user_id, kind, source_id, body FROM reflection_search ORDER BY kind, source_id').all();
  assert.equal(indexRows.length, 5, '3 reflections + 2 current anchor versions; archived versions are not indexed');
  assert.equal(indexRows.filter((row) => row.kind === 'anchor').every((row) => row.body !== '旧版独有词：琥珀旧梦只留在历史里。'), true);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM reflection_search WHERE reflection_search MATCH ? AND user_id = ?').get('"星河滚烫"', indexRows[0].user_id).n, 1);
  raw.close();

  ok(await api(runtime, token, 'GET', `/search?q=${encodeURIComponent('长'.repeat(201))}`), 400);
  assert.equal((await api(runtime, token, 'GET', `/search?q=${encodeURIComponent('长'.repeat(201))}`)).body.error.code, 'SEARCH_QUERY_TOO_LONG');
  assert.equal((await search(runtime, token, '长'.repeat(200))).query.length, 200);
});

test('P3 search sync: edits and deletes leave no stale hits; tampered/foreign index rows are filtered and verified', async (t) => {
  const dataDir = tempDataDir(t);
  copyModule(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, 'P3同步验收');
  await enableReflection(runtime, token);

  const reflection = await createReflection(runtime, token, '同步测试反思：旧词云杉在这里。', {
    newDimensionNames: ['同步维度'],
  });
  const removedReflection = await createReflection(runtime, token, '将要删除的反思：删除词冬青。');
  const anchor = await createAnchor(runtime, token, reflection.id, '同步锚点旧版：旧词紫藤。');
  await delay();
  await editAnchor(runtime, token, anchor.id, '同步锚点第二版：中段词松柏。');
  const dbPath = path.join(dataDir, 'modules', 'reflection.db');

  assert.deepEqual((await search(runtime, token, '旧词云杉')).results.map((item) => item.id), [reflection.id]);
  assert.deepEqual((await search(runtime, token, '冬青')).results.map((item) => item.id), [removedReflection.id]);
  assert.deepEqual((await search(runtime, token, '紫藤')).results, [], 'superseded anchor version is not searchable');
  assert.deepEqual((await search(runtime, token, '松柏')).results.map((item) => item.id), [anchor.id]);

  await delay();
  const newBody = '同步测试反思更新：新词银杏在这里。\n短行二。';
  ok(await api(runtime, token, 'PATCH', `/reflections/${reflection.id}`, { body: newBody, dimensionIds: [] }));
  assert.deepEqual((await search(runtime, token, '云杉')).results, [], 'old reflection body leaves no index residue');
  const reflectionHit = (await search(runtime, token, '银杏')).results;
  assert.equal(reflectionHit.length, 1);
  assert.equal(reflectionHit[0].snippet, newBody);
  assert.deepEqual((await search(runtime, token, '旧词云杉')).results, []);

  // Changing only relations updates no index row. Status also leaves the body
  // index and the version edit timestamp untouched.
  let raw = new DatabaseSync(dbPath);
  const reflectionRowBefore = { ...raw.prepare("SELECT rowid, body FROM reflection_search WHERE kind='reflection' AND source_id=?").get(reflection.id) };
  const anchorRowBefore = { ...raw.prepare("SELECT rowid, body FROM reflection_search WHERE kind='anchor' AND source_id=?").get(anchor.id) };
  const dimension = ok(await api(runtime, token, 'POST', '/dimensions', { name: '后加维度' }), 201).dimension;
  await delay();
  ok(await api(runtime, token, 'PATCH', `/reflections/${reflection.id}`, { dimensionIds: [dimension.id] }));
  assert.deepEqual({ ...raw.prepare("SELECT rowid, body FROM reflection_search WHERE kind='reflection' AND source_id=?").get(reflection.id) }, reflectionRowBefore);
  const beforeStatus = (await anchorDetail(runtime, token, anchor.id)).anchor;
  await delay();
  const marked = await changeStatus(runtime, token, anchor.id, '已确认');
  assert.equal(marked.updatedAt, beforeStatus.updatedAt);
  assert.deepEqual({ ...raw.prepare("SELECT rowid, body FROM reflection_search WHERE kind='anchor' AND source_id=?").get(anchor.id) }, anchorRowBefore);
  assert.deepEqual((await search(runtime, token, '银杏')).results.map((item) => item.id), [reflection.id]);
  assert.deepEqual((await search(runtime, token, '松柏')).results.map((item) => item.id), [anchor.id]);

  await delay();
  await editAnchor(runtime, token, anchor.id, '同步锚点第三版：新词青松。');
  assert.deepEqual((await search(runtime, token, '松柏')).results, [], 'previous current version leaves no stale anchor hit');
  assert.deepEqual((await search(runtime, token, '青松')).results.map((item) => item.id), [anchor.id]);
  assert.equal((await anchorDetail(runtime, token, anchor.id)).versions.length, 3);

  // Deleting rows removes both the source and every index copy.
  ok(await api(runtime, token, 'DELETE', `/reflections/${removedReflection.id}`));
  assert.deepEqual((await search(runtime, token, '冬青')).results, []);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM reflection_search WHERE source_id=?").get(removedReflection.id).n, 0);
  ok(await api(runtime, token, 'DELETE', `/anchors/${anchor.id}`));
  assert.deepEqual((await search(runtime, token, '青松')).results, []);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM reflection_search WHERE source_id=?").get(anchor.id).n, 0);

  // Private rows belonging to another account never enter this account's
  // results, for both FTS and short-query paths.
  const stamp = new Date().toISOString();
  raw.prepare('INSERT INTO reflections (id,user_id,body,created_at,updated_at) VALUES (?,?,?,?,?)')
    .run('foreign-reflection', 'other-user', '别账号秘密词：月桂兔只属于别人。', stamp, stamp);
  raw.prepare('INSERT INTO anchors (id,user_id,reflection_id,current_version_no,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .run('foreign-anchor', 'other-user', 'foreign-reflection', 1, stamp, stamp);
  raw.prepare('INSERT INTO anchor_versions (anchor_id,version_no,user_id,body,created_at) VALUES (?,?,?,?,?)')
    .run('foreign-anchor', 1, 'other-user', '别账号秘密锚点：星云鹿只属于别人。', stamp);
  assert.deepEqual((await search(runtime, token, '月桂兔')).results, []);
  assert.deepEqual((await search(runtime, token, '星云鹿')).results, []);
  assert.deepEqual((await search(runtime, token, '兔')).results, []);
  assert.deepEqual((await search(runtime, token, '鹿')).results, []);

  // The index is not trusted as authorization or truth. Even a forged row
  // carrying our user id is discarded unless the current source row exists,
  // belongs to us, and has exactly that current body.
  raw.prepare('INSERT INTO reflection_search(body,user_id,kind,source_id) VALUES (?,?,?,?)')
    .run('伪造的反思索引词不应出现', 'wrong-user', 'reflection', 'foreign-reflection');
  const attackerFake = raw.prepare('INSERT INTO reflection_search(body,user_id,kind,source_id) VALUES (?,?,?,?)');
  const ownerId = raw.prepare('SELECT user_id FROM reflections WHERE id=?').get(reflection.id).user_id;
  attackerFake.run('伪造的反思索引词不应出现', ownerId, 'reflection', reflection.id);
  attackerFake.run('伪造的锚点索引词不应出现', ownerId, 'anchor', 'missing-anchor');
  assert.deepEqual((await search(runtime, token, '伪造的反思索引词')).results, []);
  assert.deepEqual((await search(runtime, token, '伪造的锚点索引词')).results, []);
  // Even a forged indexed body for an existing owned anchor fails the
  // exact-current-body check: source anchors are deleted above, so use a
  // searchable reflection whose live body is different.
  attackerFake.run('伪造的正文不是当前正文', ownerId, 'reflection', reflection.id);
  assert.deepEqual((await search(runtime, token, '伪造的正文不是当前正文')).results, []);
  raw.close();

  // Genuine current data still works after seeing the forged rows.
  const finalHit = await search(runtime, token, '银杏');
  assert.deepEqual(finalHit.results.map((item) => item.id), [reflection.id]);
  assert.equal((await search(runtime, token, '月桂兔')).results.length, 0);
  raw = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM anchors WHERE user_id=?').get(ownerId).n, 0);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM reflections WHERE user_id=?').get(ownerId).n, 1);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM reflections WHERE user_id=?').get('other-user').n, 1);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM anchor_versions WHERE user_id=?').get('other-user').n, 1);
  raw.close();
});

test('P3 migration compatibility: a genuine P2-era backup restores without loss, applies 003, backfills current search and keeps archived versions out', async (t) => {
  const oldDir = tempDataDir(t);
  const legacyP2Source = await makeLegacyP2Source(t);
  copyModule(oldDir, legacyP2Source);
  const oldHost = await start(t, oldDir);
  const oldToken = await setup(oldHost, 'P2旧备份账号');
  await enableReflection(oldHost, oldToken);
  const oldFirst = await createReflection(oldHost, oldToken, '旧P2反思甲：旧时山茶开在窗前。\n第二行保留。', {
    newDimensionNames: ['旧维度甲', '旧维度乙'],
  });
  await delay();
  const oldSecond = await createReflection(oldHost, oldToken, '旧P2反思乙：旧时桂花落在书页。', {
    newDimensionNames: ['旧维度乙'],
  });
  const oldReflectionList = await listReflections(oldHost, oldToken);
  const oldDimensions = ok(await api(oldHost, oldToken, 'GET', '/dimensions')).dimensions;

  // This fixture runs the real v1 server with the real 001+002 migrations.
  // Seed genuine P2-shaped rows directly: there is no status column, no
  // search table and no 003 trigger yet.
  const core = new DatabaseSync(path.join(oldDir, 'core.db'), { readOnly: true });
  const userId = core.prepare('SELECT id FROM users LIMIT 1').get().id;
  core.close();
  const oldDbPath = path.join(oldDir, 'modules', 'reflection.db');
  const oldDb = new DatabaseSync(oldDbPath);
  const base = Date.parse('2026-12-17T08:00:00.000Z');
  const t1 = new Date(base).toISOString();
  const t2 = new Date(base + 1000).toISOString();
  const t3 = new Date(base + 2000).toISOString();
  oldDb.prepare('INSERT INTO anchors (id,user_id,reflection_id,current_version_no,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .run('legacy-anchor-1', userId, oldFirst.id, 2, t1, t2);
  oldDb.prepare('INSERT INTO anchor_versions (anchor_id,version_no,user_id,body,created_at) VALUES (?,?,?,?,?)')
    .run('legacy-anchor-1', 1, userId, '旧P2锚点第一版：旧时青竹只在历史。', t1);
  oldDb.prepare('INSERT INTO anchor_versions (anchor_id,version_no,user_id,body,created_at) VALUES (?,?,?,?,?)')
    .run('legacy-anchor-1', 2, userId, '旧P2锚点第二版：旧时松风是当前版。', t2);
  oldDb.prepare('INSERT INTO anchors (id,user_id,reflection_id,current_version_no,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .run('legacy-anchor-2', userId, oldSecond.id, 1, t3, t3);
  oldDb.prepare('INSERT INTO anchor_versions (anchor_id,version_no,user_id,body,created_at) VALUES (?,?,?,?,?)')
    .run('legacy-anchor-2', 1, userId, '旧P2第二枚锚点：旧时细雨仍清晰。', t3);
  const oldColumns = oldDb.prepare('PRAGMA table_info(anchors)').all().map((row) => row.name);
  assert.ok(!oldColumns.includes('status'));
  assert.equal(oldDb.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='reflection_search'").get().n, 0);
  oldDb.close();
  const expectedHistory = [
    { versionNo: 2, body: '旧P2锚点第二版：旧时松风是当前版。', createdAt: t2, current: true },
    { versionNo: 1, body: '旧P2锚点第一版：旧时青竹只在历史。', createdAt: t1, current: false },
  ];

  const backup = ok(await request(oldHost, '/api/v1/backups', { method: 'POST', token: oldToken }), 201).backup;
  const downloaded = await request(oldHost, `/api/v1/backups/${backup.filename}/download`, { token: oldToken });
  assert.equal(downloaded.status, 200, downloaded.text);
  await oldHost.close();

  const targetDir = tempDataDir(t);
  copyModule(targetDir);
  const target = await start(t, targetDir);
  const receivingToken = await setup(target, '恢复接收临时账号');
  ok(await request(target, '/api/v1/restore', { method: 'POST', token: receivingToken, raw: downloaded.bytes }));
  assert.equal((await request(target, '/api/v1/auth/me', { token: receivingToken })).status, 401);
  const token = await login(target, 'P2旧备份账号');

  const restoredReflections = await listReflections(target, token);
  assert.deepEqual(restoredReflections.map((item) => ({ id: item.id, body: item.body, createdAt: item.createdAt, updatedAt: item.updatedAt, dimensions: item.dimensions, anchorCount: item.anchorCount })), oldReflectionList.map((item) => ({ id: item.id, body: item.body, createdAt: item.createdAt, updatedAt: item.updatedAt, dimensions: item.dimensions, anchorCount: item.id === oldFirst.id ? 1 : 1 })));
  assert.deepEqual(ok(await api(target, token, 'GET', '/dimensions')).dimensions, oldDimensions);
  const restoredAnchors = await listAnchors(target, token);
  assert.deepEqual(restoredAnchors.map((item) => item.id), ['legacy-anchor-2', 'legacy-anchor-1']);
  for (const item of restoredAnchors) {
    assert.equal(item.status, '未验证');
    assert.equal(item.statusChangedAt, null);
  }
  assert.equal(restoredAnchors.find((item) => item.id === 'legacy-anchor-1').versionNo, 2);
  assert.equal(restoredAnchors.find((item) => item.id === 'legacy-anchor-1').updatedAt, t2);
  assert.deepEqual((await anchorDetail(target, token, 'legacy-anchor-1')).versions, expectedHistory);
  assert.deepEqual(restoredReflections.map((item) => item.anchorCount), [1, 1]);
  assert.deepEqual(
    (await listAnchors(target, token, `?reflectionId=${encodeURIComponent(oldFirst.id)}`)).map((item) => item.id),
    ['legacy-anchor-1'],
  );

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
  const upgraded = new DatabaseSync(path.join(targetDir, 'modules', 'reflection.db'), { readOnly: true });
  assert.ok(upgraded.prepare('PRAGMA table_info(anchors)').all().some((row) => row.name === 'status'));
  assert.ok(upgraded.prepare('PRAGMA table_info(anchors)').all().some((row) => row.name === 'status_changed_at'));
  assert.ok(upgraded.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='reflection_search'").get().n === 1);
  assert.equal(upgraded.prepare('SELECT COUNT(*) AS n FROM reflection_search').get().n, 4, 'two old reflections + two current anchor versions backfilled');
  assert.equal(upgraded.prepare('SELECT COUNT(*) AS n FROM reflection_search WHERE body=?').get('旧P2锚点第一版：旧时青竹只在历史。').n, 0);
  upgraded.close();

  const foundReflection = await search(target, token, '窗前');
  assert.deepEqual(foundReflection.results.map((item) => [item.kind, item.id]), [['reflection', oldFirst.id]]);
  const foundAnchor = await search(target, token, '旧时松风');
  assert.equal(foundAnchor.results.length, 1);
  assert.equal(foundAnchor.results[0].kind, 'anchor');
  assert.equal(foundAnchor.results[0].id, 'legacy-anchor-1');
  assert.equal(foundAnchor.results[0].reflectionId, oldFirst.id);
  assert.equal(foundAnchor.results[0].versionNo, 2);
  assert.equal(foundAnchor.results[0].status, '未验证');
  assert.equal(foundAnchor.results[0].statusChangedAt, null);
  assert.equal(foundAnchor.results[0].snippet, '旧P2锚点第二版：旧时松风是当前版。');
  assert.deepEqual((await search(target, token, '青竹')).results, []);
  assert.equal((await search(target, token, '旧时细雨')).results[0].id, 'legacy-anchor-2');
  assert.deepEqual((await search(target, token, '窗前')).results[0].snippet, oldFirst.body);

  // The restored database is live, not read-only: status and later versions
  // work and reindex through the triggers installed by 003.
  const updated = await changeStatus(target, token, 'legacy-anchor-1', '验证中');
  assert.equal(updated.status, '验证中');
  assert.equal(updated.updatedAt, t2);
  assert.ok(updated.statusChangedAt);
  await delay();
  const appended = await editAnchor(target, token, 'legacy-anchor-1', '恢复之后追加的第三版：新时明月。');
  assert.equal(appended.versionNo, 3, 'old version history seeds the next version number');
  assert.equal(appended.status, '验证中');
  const after = await anchorDetail(target, token, 'legacy-anchor-1');
  assert.equal(after.versions.length, 3);
  assert.deepEqual(after.versions.slice(1), expectedHistory.map((entry) => ({ ...entry, current: false })));
  assert.deepEqual((await search(target, token, '旧时松风')).results, []);
  assert.equal((await search(target, token, '新时明月')).results[0].id, 'legacy-anchor-1');
  const rows = await search(target, token, '旧时山茶');
  assert.equal(rows.results[0].snippet, oldFirst.body);
});

test('P3 backup compatibility: a new snapshot restores statuses, histories, relation counts and identical search behavior into a fresh directory', async (t) => {
  const sourceDir = tempDataDir(t);
  copyModule(sourceDir);
  const source = await start(t, sourceDir);
  const sourceToken = await setup(source, 'P3备份账号');
  await enableReflection(source, sourceToken);
  const reflection = await createReflection(source, sourceToken, '备份反思甲：快照词梧桐在开头。\n第二行。', {
    newDimensionNames: ['备份维度'],
  });
  await delay();
  const otherReflection = await createReflection(source, sourceToken, '备份反思乙：快照词石榴。');
  const anchor = await createAnchor(source, sourceToken, reflection.id, '快照锚点第一版：旧稿枇杷。');
  await delay();
  await editAnchor(source, sourceToken, anchor.id, '快照锚点第二版：快照词银杏。\n保留第二行。');
  await delay();
  const confirmed = await changeStatus(source, sourceToken, anchor.id, '已确认');
  const otherAnchor = await createAnchor(source, sourceToken, otherReflection.id, '另一枚快照锚点：快照词枫叶。');
  await delay();
  const abandoned = await changeStatus(source, sourceToken, otherAnchor.id, '已放弃');

  const expectedReflections = await listReflections(source, sourceToken);
  const expectedAnchors = await listAnchors(source, sourceToken);
  const expectedHistory = (await anchorDetail(source, sourceToken, anchor.id)).versions;
  const queries = ['快照词', '快照锚点', '银杏', '枫叶', '快', '枇杷', '快照词银杏'];
  const expectedSearch = {};
  for (const query of queries) expectedSearch[query] = await search(source, sourceToken, query);
  assert.ok(expectedSearch['快照词'].results.length >= 3);
  assert.ok(expectedSearch['银杏'].results.some((item) => item.id === anchor.id));

  const backup = ok(await request(source, '/api/v1/backups', { method: 'POST', token: sourceToken }), 201).backup;
  const downloaded = await request(source, `/api/v1/backups/${backup.filename}/download`, { token: sourceToken });
  assert.equal(downloaded.status, 200, downloaded.text);
  await delay();
  await editAnchor(source, sourceToken, anchor.id, '备份之后的第三版：快照之外的新稿。');
  await changeStatus(source, sourceToken, anchor.id, '验证中');
  ok(await api(source, sourceToken, 'DELETE', `/anchors/${otherAnchor.id}`));
  await createReflection(source, sourceToken, '备份之后的新反思：快照词之后才出现。');
  await source.close();

  const targetDir = tempDataDir(t);
  copyModule(targetDir);
  const target = await start(t, targetDir);
  const receivingToken = await setup(target, '恢复接收账号');
  ok(await request(target, '/api/v1/restore', { method: 'POST', token: receivingToken, raw: downloaded.bytes }));
  assert.equal((await request(target, '/api/v1/auth/me', { token: receivingToken })).status, 401);
  const restoredToken = await login(target, 'P3备份账号');

  assert.deepEqual(await listReflections(target, restoredToken), expectedReflections);
  assert.deepEqual(await listAnchors(target, restoredToken), expectedAnchors);
  assert.deepEqual((await anchorDetail(target, restoredToken, anchor.id)).versions, expectedHistory);
  assert.deepEqual((await anchorDetail(target, restoredToken, otherAnchor.id)).versions, [{
    versionNo: 1,
    body: '另一枚快照锚点：快照词枫叶。',
    createdAt: otherAnchor.createdAt,
    current: true,
  }]);
  assert.equal((await anchorDetail(target, restoredToken, anchor.id)).anchor.status, confirmed.status);
  assert.equal((await anchorDetail(target, restoredToken, anchor.id)).anchor.statusChangedAt, confirmed.statusChangedAt);
  assert.equal((await anchorDetail(target, restoredToken, anchor.id)).anchor.updatedAt, confirmed.updatedAt);
  assert.equal((await anchorDetail(target, restoredToken, otherAnchor.id)).anchor.status, abandoned.status);
  assert.equal((await anchorDetail(target, restoredToken, otherAnchor.id)).anchor.statusChangedAt, abandoned.statusChangedAt);
  for (const query of queries) {
    assert.deepEqual(await search(target, restoredToken, query), expectedSearch[query], `search results survive restore for ${query}`);
  }
  assert.deepEqual((await search(target, restoredToken, '备份之后')).results, []);
  assert.deepEqual((await search(target, restoredToken, '之后的新稿')).results, []);
  assert.deepEqual((await search(target, restoredToken, '枇杷')).results, []);

  await delay();
  const nextVersion = await editAnchor(target, restoredToken, anchor.id, '恢复后再写：从第二版继续到第三版，快照词竹影。');
  assert.equal(nextVersion.versionNo, 3);
  assert.equal(nextVersion.status, confirmed.status);
  assert.equal(nextVersion.statusChangedAt, confirmed.statusChangedAt);
  const nextStatus = await changeStatus(target, restoredToken, anchor.id, '验证中');
  assert.equal(nextStatus.status, '验证中');
  assert.ok(nextStatus.statusChangedAt > confirmed.statusChangedAt);
  assert.deepEqual((await search(target, restoredToken, '银杏')).results, []);
  assert.equal((await search(target, restoredToken, '竹影')).results[0].id, anchor.id);
  assert.equal((await search(target, restoredToken, '竹影')).results[0].versionNo, 3);
  assert.equal((await search(target, restoredToken, '竹影')).results[0].status, '验证中');
  assert.deepEqual((await search(target, restoredToken, '石榴')).results[0].id, otherReflection.id);
});
