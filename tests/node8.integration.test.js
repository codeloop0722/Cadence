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
const PASSWORD = 'node8 P4 overview acceptance passphrase';
const quietLogger = { debug() {}, info() {}, warn() {}, error(...args) { console.error('module error', ...args); } };
const cleanup = new WeakMap();

function tempDataDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cadence-node8-'));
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
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const response = await fetch(`${runtime.origin}${pathname}`, {
    method: options.method ?? 'GET',
    headers,
    body,
  });
  const text = await response.text();
  let parsed = null;
  if (text) {
    try { parsed = JSON.parse(text); } catch { parsed = null; }
  }
  return { status: response.status, body: parsed, text };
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

function copyModule(dataDir) {
  const target = path.join(dataDir, 'modules', 'reflection');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(MODULE_SOURCE, target, { recursive: true });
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
  assert.equal(response.body.module.state, 'enabled');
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

async function overview(runtime, token, query = '') {
  return ok(await api(runtime, token, 'GET', `/overview${query}`));
}

async function setupWorkspace(t, username) {
  const dataDir = tempDataDir(t);
  copyModule(dataDir);
  const runtime = await start(t, dataDir);
  const token = await setup(runtime, username);
  await enableReflection(runtime, token);
  return { dataDir, runtime, token };
}

test('P4 overview: owned current counts, status distribution, range validation and auth', async (t) => {
  const { dataDir, runtime, token } = await setupWorkspace(t, 'P4概览验收');
  const counts = (reflections, anchors, unbound, statuses) => ({
    reflections, anchors, unboundAnchors: unbound, statuses,
  });
  const statuses = (未验证, 验证中, 已确认, 已放弃) => ({ 未验证, 验证中, 已确认, 已放弃 });
  const shape = (reflections, anchors, unbound, statusCounts, changed) => ({
    range: 'all',
    since: null,
    current: counts(reflections, anchors, unbound, statusCounts),
    period: { newReflections: reflections, newAnchors: anchors, statusChangedAnchors: changed },
    archived: { reflections: 0, anchors: 0 },
  });

  assert.equal((await api(runtime, null, 'GET', '/overview')).status, 401);
  assert.deepEqual(await overview(runtime, token), shape(0, 0, 0, statuses(0, 0, 0, 0), 0));
  assert.deepEqual(await overview(runtime, token, '?range=all'), shape(0, 0, 0, statuses(0, 0, 0, 0), 0));
  for (const bad of ['?range=year', '?range=', '?range=7D', '?range=7d&range=30d']) {
    const response = await api(runtime, token, 'GET', `/overview${bad}`);
    assert.equal(response.status, 400, `${bad}: ${response.text}`);
    assert.equal(response.body.error.code, 'OVERVIEW_RANGE_INVALID');
  }

  const first = await createReflection(runtime, token, '第一条反思。');
  const second = await createReflection(runtime, token, '第二条反思。');
  const boundUnverified = await createBoundAnchor(runtime, token, first.id, '绑定在第一条上的未验证锚点。');
  const boundVerifying = await createBoundAnchor(runtime, token, second.id, '绑定在第二条上的验证中锚点。');
  const freeConfirmed = await createUnboundAnchor(runtime, token, '没有关联反思的已确认锚点。');
  const freeAbandoned = await createUnboundAnchor(runtime, token, '没有关联反思的已放弃锚点。');
  await changeStatus(runtime, token, boundVerifying.id, '验证中');
  await changeStatus(runtime, token, freeConfirmed.id, '已确认');
  await changeStatus(runtime, token, freeAbandoned.id, '已放弃');

  assert.deepEqual(await overview(runtime, token), shape(2, 4, 2, statuses(1, 1, 1, 1), 3));
  assert.equal(boundUnverified.status, '未验证');

  await changeStatus(runtime, token, boundUnverified.id, '验证中');
  assert.deepEqual(await overview(runtime, token), shape(2, 4, 2, statuses(0, 2, 1, 1), 4));

  ok(await api(runtime, token, 'DELETE', `/anchors/${boundVerifying.id}`));
  assert.deepEqual(await overview(runtime, token), shape(2, 3, 2, statuses(0, 1, 1, 1), 3));

  // Another account's rows never enter this account's aggregate.
  const raw = new DatabaseSync(path.join(dataDir, 'modules', 'reflection.db'));
  const stamp = new Date().toISOString();
  try {
    raw.prepare(
      'INSERT INTO reflections (id,user_id,body,created_at,updated_at) VALUES (?,?,?,?,?)',
    ).run('foreign-reflection', 'another-user', '别人的反思。', stamp, stamp);
    raw.prepare(
      `INSERT INTO anchors
        (id,user_id,reflection_id,current_version_no,created_at,updated_at,status,status_changed_at)
       VALUES (?,?,?,?,?,?,?,?)`,
    ).run('foreign-anchor', 'another-user', 'foreign-reflection', 1, stamp, stamp, '已确认', stamp);
    raw.prepare(
      'INSERT INTO anchor_versions (anchor_id,version_no,user_id,body,created_at) VALUES (?,?,?,?,?)',
    ).run('foreign-anchor', 1, 'another-user', '别人的锚点。', stamp);
  } finally {
    raw.close();
  }
  assert.deepEqual(await overview(runtime, token), shape(2, 3, 2, statuses(0, 1, 1, 1), 3));

  ok(await api(runtime, token, 'DELETE', `/reflections/${second.id}`));
  assert.deepEqual(await overview(runtime, token), shape(1, 3, 2, statuses(0, 1, 1, 1), 3));
});

test('P4 overview: 7d and 30d windows use created_at plus last status-change time only', async (t) => {
  const { dataDir, runtime, token } = await setupWorkspace(t, 'P4时间范围验收');
  const toIso = (daysAgo) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  const old8 = toIso(8);
  const old31 = toIso(31);

  const rNow = await createReflection(runtime, token, '最近写下的反思。');
  const rOld8 = await createReflection(runtime, token, '八天前写下的反思。');
  const rOld31 = await createReflection(runtime, token, '三十一天前写下的反思。');
  const aNowBound = await createBoundAnchor(runtime, token, rNow.id, '最近创建、仍绑定、未验证。');
  const aNowUnbound = await createUnboundAnchor(runtime, token, '最近创建、未关联、验证中。');
  const aOld8ChangedNow = await createBoundAnchor(runtime, token, rOld8.id, '八天前创建，今天才手动改状态。');
  const aOld8BothOld = await createUnboundAnchor(runtime, token, '八天前创建，八天前改的状态。');
  const aOld31Bound = await createBoundAnchor(runtime, token, rOld31.id, '三十一天前创建，当时改的状态。');
  await changeStatus(runtime, token, aNowUnbound.id, '验证中');
  await changeStatus(runtime, token, aOld8ChangedNow.id, '已确认');
  await changeStatus(runtime, token, aOld8BothOld.id, '已放弃');
  await changeStatus(runtime, token, aOld31Bound.id, '已确认');

  const raw = new DatabaseSync(path.join(dataDir, 'modules', 'reflection.db'));
  try {
    raw.prepare('UPDATE reflections SET created_at = ?, updated_at = ? WHERE id = ?').run(old8, old8, rOld8.id);
    raw.prepare('UPDATE reflections SET created_at = ?, updated_at = ? WHERE id = ?').run(old31, old31, rOld31.id);
    raw.prepare('UPDATE anchors SET created_at = ? WHERE id = ?').run(old8, aOld8ChangedNow.id);
    raw.prepare('UPDATE anchors SET created_at = ?, updated_at = ?, status_changed_at = ? WHERE id = ?')
      .run(old8, old8, old8, aOld8BothOld.id);
    raw.prepare('UPDATE anchors SET created_at = ?, updated_at = ?, status_changed_at = ? WHERE id = ?')
      .run(old31, old31, old31, aOld31Bound.id);
  } finally {
    raw.close();
  }

  const withoutSince = ({ since, ...rest }) => rest;
  const statuses = (未验证, 验证中, 已确认, 已放弃) => ({ 未验证, 验证中, 已确认, 已放弃 });

  const all = await overview(runtime, token, '?range=all');
  assert.equal(all.since, null);
  assert.deepEqual(all, {
    range: 'all',
    since: null,
    current: { reflections: 3, anchors: 5, unboundAnchors: 2, statuses: statuses(1, 1, 2, 1) },
    period: { newReflections: 3, newAnchors: 5, statusChangedAnchors: 4 },
    archived: { reflections: 0, anchors: 0 },
  });

  const week = await overview(runtime, token, '?range=7d');
  assert.ok(Number.isFinite(Date.parse(week.since)));
  assert.ok(Math.abs(Date.parse(week.since) - (Date.now() - 7 * 86_400_000)) < 5000);
  assert.deepEqual(withoutSince(week), {
    range: '7d',
    current: { reflections: 1, anchors: 2, unboundAnchors: 1, statuses: statuses(1, 1, 0, 0) },
    period: { newReflections: 1, newAnchors: 2, statusChangedAnchors: 2 },
    archived: { reflections: 0, anchors: 0 },
  });

  const month = await overview(runtime, token, '?range=30d');
  assert.ok(Number.isFinite(Date.parse(month.since)));
  assert.ok(Math.abs(Date.parse(month.since) - (Date.now() - 30 * 86_400_000)) < 5000);
  assert.deepEqual(withoutSince(month), {
    range: '30d',
    current: { reflections: 2, anchors: 4, unboundAnchors: 2, statuses: statuses(1, 1, 1, 1) },
    period: { newReflections: 2, newAnchors: 4, statusChangedAnchors: 3 },
    archived: { reflections: 0, anchors: 0 },
  });
});

test('tracking: active anchors follow manual status changes, with no separate title columns', async (t) => {
  const { dataDir, runtime, token } = await setupWorkspace(t, '锚点现状验收');
  assert.equal((await api(runtime, null, 'GET', '/tracking')).status, 401);

  const empty = ok(await api(runtime, token, 'GET', '/tracking?range=all'));
  assert.equal(empty.summary.activeAnchors, 0);
  assert.deepEqual(empty.anchors, []);
  assert.equal(Object.hasOwn(empty, 'events'), false);

  const reflection = await createReflection(runtime, token, '第一行就是标题\n下面保留正文。');
  assert.equal(reflection.body, '第一行就是标题\n下面保留正文。');
  assert.equal(Object.hasOwn(reflection, 'title'), false);
  assert.equal(Object.hasOwn(reflection, 'summary'), false);
  const first = await createBoundAnchor(runtime, token, reflection.id, '每天走一小段路\n不追求一次做到。');
  const second = await createUnboundAnchor(runtime, token, '睡前把手机放远一点');
  assert.equal(Object.hasOwn(first, 'title'), false);
  assert.equal(Object.hasOwn(first, 'summary'), false);

  await changeStatus(runtime, token, first.id, '验证中');
  await changeStatus(runtime, token, first.id, '已确认');
  await changeStatus(runtime, token, second.id, '已放弃');

  for (const range of ['all', '7d']) {
    const tracking = ok(await api(runtime, token, 'GET', `/tracking?range=${range}`));
    assert.equal(tracking.summary.activeAnchors, 2);
    assert.deepEqual(tracking.summary.statuses, { 未验证: 0, 验证中: 0, 已确认: 1, 已放弃: 1 });
    assert.equal(tracking.summary.statusChangedInRange, 2);
    assert.equal(tracking.anchors.length, 2);
    assert.equal(tracking.anchors.find((anchor) => anchor.id === first.id).reflection.body, reflection.body);
    assert.equal(Object.hasOwn(tracking, 'events'), false);
  }

  const firstDetail = ok(await api(runtime, token, 'GET', `/anchors/${first.id}`));
  assert.equal(Object.hasOwn(firstDetail, 'statusEvents'), false);
  const secondDetail = ok(await api(runtime, token, 'GET', `/anchors/${second.id}`));
  assert.equal(Object.hasOwn(secondDetail, 'statusEvents'), false);

  const db = new DatabaseSync(path.join(dataDir, 'modules', 'reflection.db'), { readOnly: true });
  try {
    const columns = db.prepare('PRAGMA table_info(reflections)').all().map((row) => row.name);
    assert.equal(columns.includes('title'), false);
    assert.equal(columns.includes('summary'), false);
    const statusEventsTable = db.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'anchor_status_events'",
    ).get();
    assert.equal(statusEventsTable, undefined);
  } finally {
    db.close();
  }
});
