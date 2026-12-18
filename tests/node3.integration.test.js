import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { startCadenceHost } from '../packages/kernel/src/app.js';
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  DEFAULT_BACKUP_INTERVAL_MS,
  DEFAULT_BACKUP_RETENTION,
} from '../packages/kernel/src/backup.js';
import { KERNEL_CORE_VERSION } from '../packages/kernel/src/manifest.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = path.join(ROOT, 'module-template');
const cleanup = new WeakMap();
const quietLogger = { debug() {}, info() {}, warn() {}, error() {} };
const PASSWORD = 'node3 maintenance acceptance passphrase';

function tempDataDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cadence-node3-'));
  let state = cleanup.get(t);
  if (!state) {
    state = { runtimes: [], dirs: [] };
    cleanup.set(t, state);
    t.after(async () => {
      delete globalThis.__cadenceNode3Gate;
      for (const runtime of state.runtimes) await runtime.close().catch(() => {});
      for (const item of state.dirs) {
        fs.rmSync(item, { recursive: true, force: true, maxRetries: 8, retryDelay: 60 });
      }
    });
  }
  state.dirs.push(dir);
  return dir;
}

async function start(t, dataDir, options = {}) {
  const runtime = await startCadenceHost({
    dataDir,
    port: 0,
    bcryptCost: 4,
    logger: false,
    moduleLogger: quietLogger,
    moduleDrainTimeoutMs: 1500,
    maintenanceDrainTimeoutMs: 4000,
    ...options,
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
  return { status: response.status, headers: response.headers, body: parsed, text, bytes };
}

async function authenticate(runtime, username = 'Node 3验收') {
  const credential = fs.readFileSync(runtime.setupCredentialPath, 'utf8').trim();
  const response = await request(runtime, '/setup', {
    method: 'POST',
    body: { credential, username, password: PASSWORD },
  });
  assert.equal(response.status, 201, response.text);
  return response.body.token;
}

async function login(runtime, username = 'Node 3验收') {
  return request(runtime, '/api/v1/auth/login', {
    method: 'POST',
    body: { username, password: PASSWORD },
  });
}

function writeProbeModule(dataDir, id, options = {}) {
  const directory = path.join(dataDir, 'modules', id);
  fs.mkdirSync(path.join(directory, 'server'), { recursive: true });
  fs.mkdirSync(path.join(directory, 'client'), { recursive: true });
  fs.mkdirSync(path.join(directory, 'migrations'), { recursive: true });
  const table = `probe_${id.replaceAll('-', '_')}`;
  const manifest = {
    id,
    name: `备份验收模块 ${id}`,
    version: '1.0.0',
    core: '^1.0.0',
    apiPrefix: `/api/v1/m/${id}`,
    dataFile: `modules/${id}.db`,
    migrations: ['001_init.sql'],
    server: 'server/index.js',
    client: 'client/index.js',
    uiSlots: ['nav.primary'],
    permissions: [],
    provides: [],
    consumes: [],
  };
  fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2));
  fs.writeFileSync(
    path.join(directory, 'migrations', '001_init.sql'),
    `CREATE TABLE ${table} (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, value TEXT NOT NULL);`,
  );
  const server = options.server ?? [
    'export function register(ctx) {',
    `  const table = ${JSON.stringify(table)};`,
    "  ctx.router.get('/items', async (request) => ({",
    '    items: ctx.db.prepare(`SELECT value FROM ${table} WHERE user_id = ? ORDER BY id`).all(request.cadence.user.id).map((row) => row.value),',
    '  }));',
    "  ctx.router.post('/items', async (request) => {",
    "    const value = request.body?.value;",
    "    if (typeof value !== 'string') throw new Error('value is required');",
    '    ctx.db.prepare(`INSERT INTO ${table}(user_id, value) VALUES (?, ?)`).run(request.cadence.user.id, value);',
    '    return { value };',
    '  });',
    '}',
  ].join('\n');
  fs.writeFileSync(path.join(directory, 'server', 'index.js'), server);
  fs.writeFileSync(path.join(directory, 'client', 'index.js'), [
    'export function register(ctx) {',
    "  ctx.slot.register('nav.primary', {",
    `    id: ${JSON.stringify(`${id}.nav`)}, label: ${JSON.stringify(id)}, title: ${JSON.stringify(`备份验收模块 ${id}`)},`,
    "    description: '恢复验收模块', order: 10,",
    '  });',
    '}',
  ].join('\n'));
  return directory;
}

async function addModule(runtime, token, dataDir, id, options = {}) {
  writeProbeModule(dataDir, id, options);
  const discovered = await request(runtime, '/api/v1/modules/discover', { method: 'POST', token });
  assert.equal(discovered.status, 200, discovered.text);
  const enabled = await request(runtime, `/api/v1/modules/${id}/enable`, { method: 'POST', token });
  assert.equal(enabled.status, 200, enabled.text);
  assert.equal(enabled.body.module.state, 'enabled');
}

async function addItem(runtime, token, id, value) {
  const response = await request(runtime, `/api/v1/m/${id}/items`, {
    method: 'POST',
    token,
    body: { value },
  });
  assert.equal(response.status, 200, response.text);
}

async function items(runtime, token, id) {
  const response = await request(runtime, `/api/v1/m/${id}/items`, { token });
  return response;
}

async function createBackup(runtime, token) {
  const response = await request(runtime, '/api/v1/backups', { method: 'POST', token });
  assert.equal(response.status, 201, response.text);
  return response.body.backup;
}

async function downloadBackup(runtime, token, filename) {
  const response = await request(runtime, `/api/v1/backups/${filename}/download`, { token });
  assert.equal(response.status, 200, response.text);
  return response;
}

function restore(runtime, token, archive) {
  return request(runtime, '/api/v1/restore', { method: 'POST', token, raw: archive });
}

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function resignEntry(files, manifest, entryName, data) {
  files[entryName] = data;
  const entry = manifest.databases.find((item) => item.path === entryName);
  assert.ok(entry, `manifest should list ${entryName}`);
  entry.sizeBytes = data.byteLength;
  entry.sha256 = sha256(data);
}

function pack(files, manifest) {
  files['manifest.json'] = strToU8(`${JSON.stringify(manifest, null, 2)}\n`);
  return Buffer.from(zipSync(files, { level: 6 }));
}

function sqliteValues(file, sql) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return db.prepare(sql).all();
  } finally {
    db.close();
  }
}

async function waitFor(predicate, label, timeoutMs = 2500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(`timed out waiting for ${label}`);
}

function workDirectories(dataDir, prefix) {
  return fs.readdirSync(dataDir).filter((name) => name.startsWith(prefix));
}

test('node 3: authenticated backup API, ZIP contract, checksums, retention and daily schedule', async (t) => {
  const dataDir = tempDataDir(t);
  const runtime = await start(t, dataDir, { backupRetention: 2 });
  assert.equal((await request(runtime, '/api/v1/backups', { method: 'POST' })).status, 401);
  assert.equal((await request(runtime, '/api/v1/backups')).status, 401);
  assert.equal((await request(runtime, '/api/v1/restore', { method: 'POST', raw: Buffer.from('x') })).status, 401);

  const token = await authenticate(runtime);
  const created = [];
  for (let index = 0; index < 3; index += 1) {
    created.push(await createBackup(runtime, token));
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const listed = await request(runtime, '/api/v1/backups', { token });
  assert.equal(listed.status, 200, listed.text);
  assert.equal(listed.body.backups.length, 2);
  assert.deepEqual(listed.body.schedule, {
    intervalMs: DEFAULT_BACKUP_INTERVAL_MS,
    retentionCount: 2,
    running: true,
  });
  assert.equal(DEFAULT_BACKUP_INTERVAL_MS, 24 * 60 * 60 * 1000);
  assert.equal(DEFAULT_BACKUP_RETENTION, 14);

  const latest = created.at(-1);
  assert.ok(listed.body.backups.some((item) => item.filename === latest.filename));
  assert.ok(listed.body.backups.every((item) => item.source === 'backup'));
  assert.match(latest.filename, /^cadence-backup-\d{13}-[a-f0-9]{8}\.zip$/);
  const archivedPath = path.join(dataDir, 'backups', 'full', latest.filename);
  assert.equal(fs.statSync(archivedPath).size, latest.sizeBytes);
  const downloaded = await downloadBackup(runtime, token, latest.filename);
  assert.match(downloaded.headers.get('content-type'), /^application\/zip\b/);
  assert.match(downloaded.headers.get('content-disposition'), new RegExp(latest.filename.replaceAll('.', '\\.')));
  assert.equal(sha256(downloaded.bytes), latest.sha256);
  assert.equal(downloaded.bytes.subarray(0, 2).toString('ascii'), 'PK');

  const unpacked = unzipSync(new Uint8Array(downloaded.bytes));
  assert.deepEqual(Object.keys(unpacked).sort(), ['core.db', 'manifest.json']);
  const manifest = JSON.parse(strFromU8(unpacked['manifest.json']));
  assert.equal(manifest.format, BACKUP_FORMAT);
  assert.equal(manifest.version, BACKUP_FORMAT_VERSION);
  assert.equal(manifest.createdBy.name, 'Cadence');
  assert.equal(manifest.createdBy.coreVersion, KERNEL_CORE_VERSION);
  assert.equal(manifest.databases.length, 1);
  assert.deepEqual(
    { kind: manifest.databases[0].kind, id: manifest.databases[0].id, path: manifest.databases[0].path, integrity: manifest.databases[0].integrity },
    { kind: 'core', id: 'core', path: 'core.db', integrity: 'ok' },
  );
  assert.equal(manifest.databases[0].sizeBytes, unpacked['core.db'].byteLength);
  assert.equal(manifest.databases[0].sha256, sha256(unpacked['core.db']));
  assert.equal(sqliteValues(path.join(dataDir, 'core.db'), 'PRAGMA integrity_check')[0].integrity_check, 'ok');
  assert.deepEqual(workDirectories(dataDir, '.cadence-backup-'), []);
});

test('node 3: full restore rolls data back, revokes old sessions, requires fresh login and reloads enabled modules', async (t) => {
  const dataDir = tempDataDir(t);
  const closeEvidence = [];
  let oldCore;
  let oldModules;
  let oldModuleDb;
  const runtime = await start(t, dataDir, {
    maintenanceHooks: {
      afterInstall(relative, count) {
        // Observe the Windows replacement boundary: the old handles must
        // already be closed while the replacement files are being renamed in.
        closeEvidence.push({
          relative,
          count,
          coreOpen: oldCore.isOpen,
          moduleOpen: oldModuleDb.isOpen,
          oldModuleRuntimes: oldModules.runtimes.size,
          runtimeCoreOpen: runtime.db.isOpen,
        });
      },
    },
  });
  const originalToken = await authenticate(runtime, '恢复前用户');
  await addModule(runtime, originalToken, dataDir, 'example');
  await addItem(runtime, originalToken, 'example', 'snapshot-A');
  const backup = await createBackup(runtime, originalToken);
  const archived = await downloadBackup(runtime, originalToken, backup.filename);
  assert.deepEqual(
    Object.keys(unzipSync(new Uint8Array(archived.bytes))).sort(),
    ['core.db', 'manifest.json', 'modules/example.db'],
  );

  await addItem(runtime, originalToken, 'example', 'after-snapshot-must-disappear');
  const secondToken = (await login(runtime, '恢复前用户')).body.token;
  assert.ok(secondToken);
  assert.equal((await request(runtime, '/api/v1/auth/me', { token: secondToken })).status, 200);
  assert.deepEqual((await items(runtime, originalToken, 'example')).body.items, [
    'snapshot-A',
    'after-snapshot-must-disappear',
  ]);

  oldCore = runtime.db;
  oldModules = runtime.modules;
  oldModuleDb = oldModules.runtimes.get('example').dbHandle;
  const restored = await restore(runtime, originalToken, archived.bytes);
  assert.equal(restored.status, 200, restored.text);
  assert.equal(restored.body.restored, true);
  assert.equal(restored.body.reloginRequired, true);
  assert.deepEqual(restored.body.orphaned, []);
  assert.ok(closeEvidence.length >= 2, 'core and module replacement must both pass through the install hook');
  for (const observed of closeEvidence) {
    assert.equal(observed.coreOpen, false, 'old core SQLite handle must be closed before installing files');
    assert.equal(observed.moduleOpen, false, 'old module SQLite handle must be closed before installing files');
    assert.equal(observed.oldModuleRuntimes, 0, 'old module runtimes must already be shut down');
    assert.equal(observed.runtimeCoreOpen, false, 'the public runtime must not expose a live old core handle during install');
  }
  assert.equal(oldCore.isOpen, false);
  assert.equal(oldModuleDb.isOpen, false);
  assert.notEqual(runtime.db, oldCore);
  assert.notEqual(runtime.modules, oldModules);
  assert.equal(runtime.db.isOpen, true);
  assert.match(restored.body.preRestoreBackup.filename, /^cadence-backup-\d{13}-[a-f0-9]{8}\.zip$/);
  assert.equal(
    fs.existsSync(path.join(dataDir, 'backups', 'pre-restore', restored.body.preRestoreBackup.filename)),
    true,
  );

  for (const token of [originalToken, secondToken]) {
    const me = await request(runtime, '/api/v1/auth/me', { token });
    assert.equal(me.status, 401, 'both sessions captured before restore must be revoked');
    assert.equal(me.body.error.code, 'UNAUTHENTICATED');
    assert.equal((await request(runtime, '/api/v1/modules', { token })).status, 401);
    assert.equal((await items(runtime, token, 'example')).status, 401);
  }
  const freshLogin = await login(runtime, '恢复前用户');
  assert.equal(freshLogin.status, 200, freshLogin.text);
  assert.equal(typeof freshLogin.body.token, 'string');
  assert.notEqual(freshLogin.body.token, originalToken);
  const freshToken = freshLogin.body.token;

  assert.deepEqual((await items(runtime, freshToken, 'example')).body.items, ['snapshot-A']);
  const backupsAfterRestore = await request(runtime, '/api/v1/backups', { token: freshToken });
  assert.equal(backupsAfterRestore.status, 200, backupsAfterRestore.text);
  const safety = backupsAfterRestore.body.backups.find((item) => item.source === 'pre-restore');
  assert.ok(safety, 'the automatic pre-restore backup must be listed and downloadable after fresh login');
  assert.equal(safety.filename, restored.body.preRestoreBackup.filename);
  const safetyDownload = await downloadBackup(runtime, freshToken, safety.filename);
  assert.equal(sha256(safetyDownload.bytes), restored.body.preRestoreBackup.sha256);
  assert.ok(unzipSync(new Uint8Array(safetyDownload.bytes))['modules/example.db']);
  const modules = await request(runtime, '/api/v1/modules', { token: freshToken });
  assert.equal(modules.status, 200, modules.text);
  assert.equal(modules.body.modules.find((item) => item.id === 'example').state, 'enabled');
  const slots = await request(runtime, '/api/v1/slots', { token: freshToken });
  assert.ok(slots.body.slots.some((slot) => slot.id === 'example.nav'));
  assert.deepEqual(
    sqliteValues(path.join(dataDir, 'core.db'), 'SELECT version FROM schema_version ORDER BY version').map((row) => row.version),
    [1, 2],
  );
  assert.deepEqual(workDirectories(dataDir, '.cadence-restore-'), []);
  assert.deepEqual(workDirectories(dataDir, '.cadence-backup-'), []);
});

test('node 3: malformed, traversal, checksum, corrupt SQLite and incompatible packages leave live data untouched', async (t) => {
  const dataDir = tempDataDir(t);
  const runtime = await start(t, dataDir);
  const token = await authenticate(runtime);
  await addModule(runtime, token, dataDir, 'example');
  await addItem(runtime, token, 'example', 'original survives');
  const backup = await createBackup(runtime, token);
  const archived = await downloadBackup(runtime, token, backup.filename);
  await addItem(runtime, token, 'example', 'current edit survives');

  const checkUntouched = async () => {
    const me = await request(runtime, '/api/v1/auth/me', { token });
    assert.equal(me.status, 200, 'failed restore must reopen the original core and keep its session');
    const current = await items(runtime, token, 'example');
    assert.equal(current.status, 200, current.text);
    assert.deepEqual(current.body.items, ['original survives', 'current edit survives']);
    assert.equal((await request(runtime, '/api/v1/backups', { token })).body.backups.length, 1);
    const preRoot = path.join(dataDir, 'backups', 'pre-restore');
    assert.equal(fs.existsSync(preRoot) ? fs.readdirSync(preRoot).length : 0, 0);
    assert.deepEqual(workDirectories(dataDir, '.cadence-restore-'), []);
    assert.equal(sqliteValues(path.join(dataDir, 'core.db'), 'PRAGMA integrity_check')[0].integrity_check, 'ok');
  };

  const garbage = await restore(runtime, token, Buffer.from('this is not a zip archive'));
  assert.equal(garbage.status, 422, garbage.text);
  assert.equal(garbage.body.error.code, 'RESTORE_PACKAGE_INVALID');
  await checkUntouched();

  const originalFiles = unzipSync(new Uint8Array(archived.bytes));
  const escapeName = `../cadence-node3-escape-${crypto.randomBytes(4).toString('hex')}.txt`;
  const traversal = await restore(runtime, token, Buffer.from(zipSync({
    ...originalFiles,
    [escapeName]: strToU8('must never be extracted'),
  })));
  assert.equal(traversal.status, 422, traversal.text);
  assert.equal(traversal.body.error.code, 'RESTORE_PACKAGE_INVALID');
  assert.equal(fs.existsSync(path.join(path.dirname(dataDir), path.basename(escapeName))), false);
  await checkUntouched();

  const checksumFiles = unzipSync(new Uint8Array(archived.bytes));
  const tamperedCore = Buffer.from(checksumFiles['core.db']);
  tamperedCore[100] ^= 0xff;
  checksumFiles['core.db'] = new Uint8Array(tamperedCore);
  const mismatch = await restore(runtime, token, Buffer.from(zipSync(checksumFiles)));
  assert.equal(mismatch.status, 422, mismatch.text);
  assert.equal(mismatch.body.error.code, 'RESTORE_CHECKSUM_MISMATCH');
  await checkUntouched();

  const corruptFiles = unzipSync(new Uint8Array(archived.bytes));
  const corruptManifest = JSON.parse(strFromU8(corruptFiles['manifest.json']));
  resignEntry(corruptFiles, corruptManifest, 'core.db', strToU8('SQLite format 3 but not a valid database'));
  const corrupt = await restore(runtime, token, pack(corruptFiles, corruptManifest));
  assert.equal(corrupt.status, 422, corrupt.text);
  assert.equal(corrupt.body.error.code, 'RESTORE_INTEGRITY_FAILED');
  await checkUntouched();

  const futurePath = path.join(dataDir, '.future-schema-probe.db');
  try {
    fs.writeFileSync(futurePath, originalFiles['core.db']);
    const future = new DatabaseSync(futurePath);
    try { future.exec('UPDATE schema_version SET version = 999 WHERE version = 2;'); } finally { future.close(); }
    const futureBytes = new Uint8Array(fs.readFileSync(futurePath));
    const futureFiles = unzipSync(new Uint8Array(archived.bytes));
    const futureManifest = JSON.parse(strFromU8(futureFiles['manifest.json']));
    resignEntry(futureFiles, futureManifest, 'core.db', futureBytes);
    const incompatible = await restore(runtime, token, pack(futureFiles, futureManifest));
    assert.equal(incompatible.status, 422, incompatible.text);
    assert.equal(incompatible.body.error.code, 'RESTORE_INCOMPATIBLE');
  } finally {
    fs.rmSync(futurePath, { force: true });
  }
  await checkUntouched();
});

test('node 3: a failure midway through file replacement rolls back files and reopens the original stack', async (t) => {
  const dataDir = tempDataDir(t);
  let installs = 0;
  const hooks = {
    afterInstall(_relative, count) {
      installs = count;
      if (count === 2) throw new Error('injected failure after second installed file');
    },
  };
  const runtime = await start(t, dataDir, { maintenanceHooks: hooks });
  const token = await authenticate(runtime);
  await addModule(runtime, token, dataDir, 'example');
  await addItem(runtime, token, 'example', 'snapshot value');
  const backup = await createBackup(runtime, token);
  const archived = await downloadBackup(runtime, token, backup.filename);
  await addItem(runtime, token, 'example', 'present before failed restore');

  const failed = await restore(runtime, token, archived.bytes);
  assert.equal(failed.status, 500, failed.text);
  assert.equal(failed.body.error.code, 'RESTORE_FAILED');
  assert.match(failed.body.error.message, /injected failure after second installed file/);
  assert.ok(installs >= 2, 'fault must occur after replacement started');

  assert.equal((await request(runtime, '/api/v1/auth/me', { token })).status, 200);
  assert.deepEqual((await items(runtime, token, 'example')).body.items, [
    'snapshot value',
    'present before failed restore',
  ]);
  assert.equal(fs.existsSync(path.join(dataDir, 'backups', 'pre-restore')), true);
  assert.equal(fs.readdirSync(path.join(dataDir, 'backups', 'pre-restore')).length, 1);
  assert.equal(sqliteValues(path.join(dataDir, 'core.db'), 'PRAGMA integrity_check')[0].integrity_check, 'ok');
  assert.equal(
    sqliteValues(path.join(dataDir, 'modules', 'example.db'), 'PRAGMA integrity_check')[0].integrity_check,
    'ok',
  );
  assert.deepEqual(workDirectories(dataDir, '.cadence-restore-'), []);
  assert.deepEqual(workDirectories(dataDir, '.cadence-backup-'), []);
});

test('node 3: if rollback itself is incomplete, the response is explicit and the on-disk recovery evidence is retained', async (t) => {
  const dataDir = tempDataDir(t);
  const runtime = await start(t, dataDir);
  const token = await authenticate(runtime, '回滚故障验收');
  await addModule(runtime, token, dataDir, 'example');
  await addItem(runtime, token, 'example', 'before restore');
  const backup = await createBackup(runtime, token);
  const archived = await downloadBackup(runtime, token, backup.filename);

  // White-box fault injection: the replacement succeeds, but the rollback
  // implementation reports that it cannot put the original files back.
  const originalRollback = runtime.maintenance._rollbackApplied;
  const originalReopen = runtime.maintenance.reopenDatabases;
  runtime.maintenance._rollbackApplied = () => ['injected rollback failure'];
  runtime.maintenance.reopenDatabases = async () => {
    throw new Error('injected reopen failure');
  };
  const injected = await restore(runtime, token, archived.bytes);
  runtime.maintenance._rollbackApplied = originalRollback;
  runtime.maintenance.reopenDatabases = originalReopen;
  assert.equal(injected.status, 500, injected.text);
  assert.equal(injected.body.error.code, 'RESTORE_ROLLBACK_FAILED');
  assert.match(injected.body.error.message, /injected rollback failure/);

  const retained = workDirectories(dataDir, '.cadence-restore-');
  assert.equal(retained.length, 1, 'incomplete rollback evidence must not be deleted by cleanup');
  assert.equal(fs.existsSync(path.join(dataDir, retained[0], 'rollback', 'core.db')), true);
  assert.equal(fs.readdirSync(path.join(dataDir, 'backups', 'pre-restore')).length, 1);
});

test('node 3: maintenance gate drains an in-flight request, rejects new work, and serializes maintenance operations', async (t) => {
  const dataDir = tempDataDir(t);
  const runtime = await start(t, dataDir);
  const token = await authenticate(runtime);
  let releaseHold;
  let markEntered;
  const entered = new Promise((resolve) => { markEntered = resolve; });
  const hold = new Promise((resolve) => { releaseHold = resolve; });
  globalThis.__cadenceNode3Gate = { entered: markEntered, hold };
  await addModule(runtime, token, dataDir, 'slow', {
    server: [
      'export function register(ctx) {',
      "  ctx.router.get('/hold', async () => {",
      '    const gate = globalThis.__cadenceNode3Gate;',
      '    gate.entered();',
      '    await gate.hold;',
      '    return { released: true };',
      '  });',
      '}',
    ].join('\n'),
  });

  const inFlight = request(runtime, '/api/v1/m/slow/hold', { token });
  await entered;
  const backupPromise = request(runtime, '/api/v1/backups', { method: 'POST', token });
  await waitFor(() => runtime.maintenance.active === true, 'maintenance active');

  const rejected = await request(runtime, '/api/v1/modules', { token });
  assert.equal(rejected.status, 503, rejected.text);
  assert.equal(rejected.body.error.code, 'MAINTENANCE_IN_PROGRESS');
  assert.equal(rejected.headers.get('retry-after'), '1');
  const concurrent = await request(runtime, '/api/v1/backups', { method: 'POST', token });
  assert.equal(concurrent.status, 409, concurrent.text);
  assert.equal(concurrent.body.error.code, 'MAINTENANCE_IN_PROGRESS');
  const health = await request(runtime, '/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'ok');
  const blockedHold = await request(runtime, '/api/v1/m/slow/hold', { token });
  assert.equal(blockedHold.status, 503, blockedHold.text);

  releaseHold();
  const finished = await inFlight;
  assert.equal(finished.status, 200, finished.text);
  assert.equal(finished.body.released, true);
  const backupResponse = await backupPromise;
  assert.equal(backupResponse.status, 201, backupResponse.text);
  assert.equal(runtime.maintenance.active, false);
  assert.equal((await request(runtime, '/api/v1/modules', { token })).status, 200);
});

test('node 3: missing-module data moves to orphan, is never loaded or deleted, and remains readable and backup-able', async (t) => {
  const dataDir = tempDataDir(t);
  let runtime = await start(t, dataDir);
  const originalToken = await authenticate(runtime, '孤立数据验收');
  await addModule(runtime, originalToken, dataDir, 'gone');
  await addItem(runtime, originalToken, 'gone', 'do-not-delete-orphan');
  const backup = await createBackup(runtime, originalToken);
  const archived = await downloadBackup(runtime, originalToken, backup.filename);

  await runtime.close();
  const moduleDirectory = path.resolve(dataDir, 'modules', 'gone');
  assert.equal(moduleDirectory, path.join(dataDir, 'modules', 'gone'));
  fs.rmSync(moduleDirectory, { recursive: true, force: true });
  assert.equal(fs.existsSync(moduleDirectory), false);
  assert.equal(fs.existsSync(path.join(dataDir, 'modules', 'gone.db')), true);

  runtime = await start(t, dataDir);
  assert.equal((await request(runtime, '/api/v1/auth/me', { token: originalToken })).status, 200);
  const missing = await request(runtime, '/api/v1/modules/gone', { token: originalToken });
  assert.equal(missing.status, 200, missing.text);
  assert.equal(missing.body.module.state, 'invalid');
  assert.match(missing.body.module.error, /MANIFEST_MISSING/);
  assert.equal((await request(runtime, '/api/v1/m/gone/items', { token: originalToken })).status, 404);

  const restored = await restore(runtime, originalToken, archived.bytes);
  assert.equal(restored.status, 200, restored.text);
  assert.deepEqual(restored.body.orphaned, [{
    moduleId: 'gone',
    originalDataFile: 'modules/gone.db',
    orphanedTo: 'orphan/gone.db',
  }]);
  assert.equal((await request(runtime, '/api/v1/auth/me', { token: originalToken })).status, 401);
  const freshLogin = await login(runtime, '孤立数据验收');
  assert.equal(freshLogin.status, 200, freshLogin.text);
  const token = freshLogin.body.token;

  const state = await request(runtime, '/api/v1/modules/gone', { token });
  assert.equal(state.body.module.state, 'invalid');
  assert.match(state.body.module.error, /MANIFEST_MISSING/);
  assert.equal((await request(runtime, '/api/v1/slots', { token })).body.slots.some((slot) => slot.id === 'gone.nav'), false);
  assert.equal((await items(runtime, token, 'gone/items')).status, 404);
  assert.equal(fs.existsSync(path.join(dataDir, 'modules', 'gone.db')), false);
  const orphanPath = path.join(dataDir, 'orphan', 'gone.db');
  assert.equal(fs.existsSync(orphanPath), true);
  assert.deepEqual(
    sqliteValues(orphanPath, 'SELECT value FROM probe_gone ORDER BY id').map((row) => row.value),
    ['do-not-delete-orphan'],
  );
  assert.equal(sqliteValues(orphanPath, 'PRAGMA integrity_check')[0].integrity_check, 'ok');

  const second = await createBackup(runtime, token);
  const secondArchive = await downloadBackup(runtime, token, second.filename);
  const manifest = JSON.parse(strFromU8(unzipSync(new Uint8Array(secondArchive.bytes))['manifest.json']));
  assert.ok(manifest.databases.some((item) => item.kind === 'orphan' && item.id === 'gone' && item.path === 'orphan/gone.db'));
});

test('node 3: an installed but core-incompatible module is not loaded after restore, while its data is retained', async (t) => {
  const dataDir = tempDataDir(t);
  let runtime = await start(t, dataDir);
  const originalToken = await authenticate(runtime, '兼容性验收');
  await addModule(runtime, originalToken, dataDir, 'future');
  await addItem(runtime, originalToken, 'future', 'retain-but-do-not-load');
  const backup = await createBackup(runtime, originalToken);
  const archived = await downloadBackup(runtime, originalToken, backup.filename);

  await runtime.close();
  const manifestPath = path.join(dataDir, 'modules', 'future', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.core = '^99.0.0';
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  runtime = await start(t, dataDir);
  const before = await request(runtime, '/api/v1/modules/future', { token: originalToken });
  assert.equal(before.body.module.state, 'invalid');
  const restored = await restore(runtime, originalToken, archived.bytes);
  assert.equal(restored.status, 200, restored.text);
  assert.deepEqual(restored.body.orphaned, []);
  assert.equal((await request(runtime, '/api/v1/auth/me', { token: originalToken })).status, 401);
  const freshToken = (await login(runtime, '兼容性验收')).body.token;

  const after = await request(runtime, '/api/v1/modules/future', { token: freshToken });
  assert.equal(after.status, 200, after.text);
  assert.equal(after.body.module.state, 'invalid');
  assert.equal((await request(runtime, '/api/v1/slots', { token: freshToken })).body.slots.some((slot) => slot.id === 'future.nav'), false);
  assert.equal((await request(runtime, '/api/v1/m/future/items', { token: freshToken })).status, 404);
  assert.equal(fs.existsSync(path.join(dataDir, 'orphan', 'future.db')), false);
  const retainedPath = path.join(dataDir, 'modules', 'future.db');
  assert.deepEqual(
    sqliteValues(retainedPath, 'SELECT value FROM probe_future ORDER BY id').map((row) => row.value),
    ['retain-but-do-not-load'],
  );
  assert.equal(sqliteValues(retainedPath, 'PRAGMA integrity_check')[0].integrity_check, 'ok');
});

test('node 3: an oversized restore upload is rejected before maintenance closes or replaces anything', async (t) => {
  const dataDir = tempDataDir(t);
  const runtime = await start(t, dataDir, { maxBackupArchiveBytes: 1024 });
  const token = await authenticate(runtime, '上传限制验收');
  await addModule(runtime, token, dataDir, 'example');
  await addItem(runtime, token, 'example', 'current data survives oversized upload');

  const rejected = await restore(runtime, token, Buffer.alloc(2048, 0x41));
  assert.equal(rejected.status, 413, rejected.text);
  assert.equal(rejected.body.error.code, 'PAYLOAD_TOO_LARGE');

  assert.equal((await request(runtime, '/api/v1/auth/me', { token })).status, 200);
  assert.deepEqual((await items(runtime, token, 'example')).body.items, ['current data survives oversized upload']);
  assert.equal(sqliteValues(path.join(dataDir, 'core.db'), 'PRAGMA integrity_check')[0].integrity_check, 'ok');
  assert.deepEqual(workDirectories(dataDir, '.cadence-restore-'), []);
  assert.deepEqual(workDirectories(dataDir, '.cadence-backup-'), []);
  assert.equal(fs.existsSync(path.join(dataDir, 'backups', 'pre-restore')), false);
});

test('node 3: a fresh machine can restore another computer backup before creating any local account', async (t) => {
  const sourceDir = tempDataDir(t);
  const targetDir = tempDataDir(t);
  const source = await start(t, sourceDir);
  const originalToken = await authenticate(source, '另一台电脑的用户');
  await addModule(source, originalToken, sourceDir, 'example');
  await addItem(source, originalToken, 'example', 'from-other-computer');
  const backup = await createBackup(source, originalToken);
  const archived = await downloadBackup(source, originalToken, backup.filename);

  // The destination has the module source but no account, no core data and no module database.
  writeProbeModule(targetDir, 'example');
  const target = await start(t, targetDir);
  const initialStatus = await request(target, '/setup/status');
  assert.equal(initialStatus.status, 200, initialStatus.text);
  assert.equal(initialStatus.body.setupRequired, true);
  assert.equal(initialStatus.body.authenticated, false);
  const credential = fs.readFileSync(target.setupCredentialPath, 'utf8').trim();
  assert.match(credential, /^[A-Z0-9]{4}(?:-[A-Z0-9]{4}){3}$/);

  // Browser preflight must allow the two first-run restore headers, including in the DSH webview.
  const preflight = await request(target, '/local/restore', {
    method: 'OPTIONS',
    headers: {
      Origin: target.origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,x-cadence-setup-restore,x-cadence-setup-credential',
    },
  });
  assert.equal(preflight.status, 204, preflight.text);
  const allowedHeaders = preflight.headers.get('access-control-allow-headers') ?? '';
  assert.match(allowedHeaders, /x-cadence-setup-restore/i);
  assert.match(allowedHeaders, /x-cadence-setup-credential/i);

  // The normal restore endpoint still requires a logged-in user on the new machine.
  const unauthenticated = await request(target, '/api/v1/restore', { method: 'POST', raw: archived.bytes });
  assert.equal(unauthenticated.status, 401, unauthenticated.text);
  assert.equal(unauthenticated.body.error.code, 'UNAUTHENTICATED');

  // A first-run restore must come from an allowed Cadence origin, be explicitly confirmed, and present the local one-time credential.
  const wrongOrigin = await request(target, '/local/restore', {
    method: 'POST',
    raw: archived.bytes,
    headers: {
      Origin: 'https://untrusted.invalid',
      'X-Cadence-Setup-Restore': '1',
      'X-Cadence-Setup-Credential': credential,
    },
  });
  assert.equal(wrongOrigin.status, 403, wrongOrigin.text);
  assert.equal(wrongOrigin.body.error.code, 'UNTRUSTED_ORIGIN');

  const unconfirmed = await request(target, '/local/restore', {
    method: 'POST',
    raw: archived.bytes,
    headers: { Origin: target.origin, 'X-Cadence-Setup-Credential': credential },
  });
  assert.equal(unconfirmed.status, 403, unconfirmed.text);
  assert.equal(unconfirmed.body.error.code, 'RESTORE_NOT_CONFIRMED');

  const wrongCredential = await request(target, '/local/restore', {
    method: 'POST',
    raw: archived.bytes,
    headers: {
      Origin: target.origin,
      'X-Cadence-Setup-Restore': '1',
      'X-Cadence-Setup-Credential': 'AAAA-BBBB-CCCC-DDDD',
    },
  });
  assert.equal(wrongCredential.status, 401, wrongCredential.text);
  assert.equal(wrongCredential.body.error.code, 'INVALID_SETUP_CREDENTIAL');
  assert.equal((await request(target, '/setup/status')).body.setupRequired, true);

  const restored = await request(target, '/local/restore', {
    method: 'POST',
    raw: archived.bytes,
    headers: {
      Origin: target.origin,
      'X-Cadence-Setup-Restore': '1',
      'X-Cadence-Setup-Credential': credential,
    },
  });
  assert.equal(restored.status, 200, restored.text);
  assert.equal(restored.body.restored, true);
  assert.equal(restored.body.reloginRequired, true);
  assert.deepEqual(restored.body.orphaned, []);
  assert.match(restored.body.preRestoreBackup.filename, /^cadence-backup-\d{13}-[a-f0-9]{8}\.zip$/);
  assert.equal(
    fs.existsSync(path.join(targetDir, 'backups', 'pre-restore', restored.body.preRestoreBackup.filename)),
    true,
  );

  // Restoring brings the source account and consumes the one-time setup credential.
  const after = await request(target, '/setup/status');
  assert.equal(after.status, 200, after.text);
  assert.equal(after.body.setupRequired, false);
  assert.equal(after.body.authenticated, false);
  assert.equal(fs.existsSync(target.setupCredentialPath), false);

  // No throwaway account was needed: the original source credentials log in and see the restored data.
  const freshLogin = await login(target, '另一台电脑的用户');
  assert.equal(freshLogin.status, 200, freshLogin.text);
  const freshToken = freshLogin.body.token;
  const me = await request(target, '/api/v1/auth/me', { token: freshToken });
  assert.equal(me.status, 200, me.text);
  assert.equal(me.body.user.username, '另一台电脑的用户');
  assert.deepEqual((await items(target, freshToken, 'example')).body.items, ['from-other-computer']);
  const modules = await request(target, '/api/v1/modules', { token: freshToken });
  assert.equal(modules.status, 200, modules.text);
  assert.equal(modules.body.modules.find((item) => item.id === 'example').state, 'enabled');

  // Once the backup account exists, the unauthenticated first-run restore endpoint is permanently closed.
  const replay = await request(target, '/local/restore', {
    method: 'POST',
    raw: archived.bytes,
    headers: {
      Origin: target.origin,
      'X-Cadence-Setup-Restore': '1',
      'X-Cadence-Setup-Credential': credential,
    },
  });
  assert.equal(replay.status, 409, replay.text);
  assert.equal(replay.body.error.code, 'SETUP_ALREADY_COMPLETED');

  assert.deepEqual(workDirectories(targetDir, '.cadence-restore-'), []);
  assert.deepEqual(workDirectories(targetDir, '.cadence-backup-'), []);
});
