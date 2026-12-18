import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { startCadenceHost } from '../packages/kernel/src/app.js';
import { openCoreDatabase } from '../packages/kernel/src/database.js';
import {
  KERNEL_CORE_VERSION,
  checkCoreRange,
  validateManifest,
} from '../packages/kernel/src/manifest.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = path.join(ROOT, 'module-template');
const cleanup = new WeakMap();

function tempDataDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cadence-node2-'));
  let state = cleanup.get(t);
  if (!state) {
    state = { runtimes: [], dirs: [] };
    cleanup.set(t, state);
    t.after(async () => {
      for (const runtime of state.runtimes) await runtime.close();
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
    moduleDrainTimeoutMs: 1500,
    ...options,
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
  return { status: response.status, headers: response.headers, body: parsed, text };
}

async function authenticate(runtime) {
  const credential = fs.readFileSync(runtime.setupCredentialPath, 'utf8').trim();
  const response = await request(runtime, '/setup', {
    method: 'POST',
    body: { credential, username: 'Node 2验收', password: 'module manager acceptance passphrase' },
  });
  assert.equal(response.status, 201);
  return response.body.token;
}

function copyTemplate(dataDir) {
  const target = path.join(dataDir, 'modules', 'example');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(TEMPLATE, target, { recursive: true });
  return target;
}

function writeModule(dataDir, id, options = {}) {
  const directory = path.join(dataDir, 'modules', id);
  fs.mkdirSync(path.join(directory, 'server'), { recursive: true });
  fs.mkdirSync(path.join(directory, 'client'), { recursive: true });
  fs.mkdirSync(path.join(directory, 'migrations'), { recursive: true });
  const table = `probe_${id.replaceAll('-', '_')}`;
  const migrations = options.migrations ?? [
    { name: '001_init.sql', sql: `CREATE TABLE ${table} (id INTEGER PRIMARY KEY, value TEXT);` },
  ];
  const manifest = {
    id,
    name: `验收模块 ${id}`,
    version: '1.0.0',
    core: '^1.0.0',
    apiPrefix: `/api/v1/m/${id}`,
    dataFile: `modules/${id}.db`,
    migrations: migrations.map((item) => item.name),
    server: 'server/index.js',
    client: 'client/index.js',
    uiSlots: ['nav.primary'],
    permissions: [],
    provides: [],
    consumes: [],
    ...(options.manifest ?? {}),
  };
  fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2));
  for (const migration of migrations) {
    fs.writeFileSync(path.join(directory, 'migrations', migration.name), migration.sql);
  }
  const server = options.server ?? [
    'export function register(ctx) {',
    `  ctx.router.get('/ping', async () => ({ module: ${JSON.stringify(id)} }));`,
    '}',
  ].join('\n');
  fs.writeFileSync(path.join(directory, 'server', 'index.js'), server);
  const client = options.client ?? [
    'export function register(ctx) {',
    `  ctx.slot.register('nav.primary', {`,
    `    id: ${JSON.stringify(`${id}.nav`)}, label: ${JSON.stringify(id)}, title: ${JSON.stringify(`验收模块 ${id}`)},`,
    '    description: \'集成验收模块\', order: 10,',
    '  });',
    '}',
  ].join('\n');
  fs.writeFileSync(path.join(directory, 'client', 'index.js'), client);
  return directory;
}

function editManifest(dataDir, id, mutate) {
  const manifestPath = path.join(dataDir, 'modules', id, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  mutate(manifest);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
}

function moduleByName(list, id) {
  const found = list.modules.find((item) => item.id === id);
  assert.ok(found, `modules list should contain ${id}`);
  return found;
}

async function waitFor(predicate, label, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(`timed out waiting for ${label}`);
}

test('node 2: manifest contract, semver compatibility, strict dataFile and allowed slots', () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'cadence-node2-contract-'));
  try {
    const moduleRoot = path.join(workspace, 'modules');
    const moduleDir = path.join(moduleRoot, 'example');
    fs.mkdirSync(moduleRoot, { recursive: true });
    fs.cpSync(TEMPLATE, moduleDir, { recursive: true });
    const manifestPath = path.join(moduleDir, 'manifest.json');
    const original = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const validate = (value) => validateManifest(value, { modulesRoot: moduleRoot, moduleId: 'example' });
    assert.equal(validate(original).ok, true);
    assert.equal(checkCoreRange('^1.0.0', KERNEL_CORE_VERSION).matches, true);
    assert.equal(checkCoreRange('>=1.0.0 <2.0.0 || ^3.0.0', KERNEL_CORE_VERSION).matches, true);
    assert.equal(checkCoreRange('^2.0.0', KERNEL_CORE_VERSION).matches, false);
    assert.equal(checkCoreRange('not-semver', KERNEL_CORE_VERSION).valid, false);

    const expectCode = (mutate, code) => {
      const candidate = structuredClone(original);
      mutate(candidate);
      const result = validate(candidate);
      assert.equal(result.ok, false, `expected invalid manifest with ${code}`);
      assert.ok(result.errors.some((item) => item.code === code), `expected ${code}, got ${JSON.stringify(result.errors)}`);
    };
    expectCode((manifest) => { delete manifest.permissions; }, 'MANIFEST_FIELD_MISSING');
    expectCode((manifest) => { manifest.core = '^2.0.0'; }, 'INCOMPATIBLE_CORE');
    expectCode((manifest) => { manifest.core = 'garbage'; }, 'INVALID_CORE_RANGE');
    expectCode((manifest) => { manifest.uiSlots.push('page.other'); }, 'SLOT_NOT_ALLOWED');
    expectCode((manifest) => { manifest.uiSlots.push('settings.section.other'); }, 'SLOT_NOT_ALLOWED');
    expectCode((manifest) => { manifest.uiSlots.push('arbitrary.slot'); }, 'SLOT_NOT_ALLOWED');
    expectCode((manifest) => { manifest.migrations = ['002_init.sql']; }, 'MANIFEST_FIELD_INVALID');
    expectCode((manifest) => { manifest.migrations.push('002_extra.sql'); }, 'MODULE_MIGRATION_MISSING');
    expectCode((manifest) => { manifest.server = '../server/index.js'; }, 'MANIFEST_FIELD_INVALID');
    for (const dataFile of [
      '../modules/example.db',
      'modules/../example.db',
      'modules/sub/example.db',
      '/modules/example.db',
      'C:\\data\\modules\\example.db',
      'modules/example.db/inside',
      'modules/other.db',
      './modules/example.db',
      'modules\\example.db',
    ]) {
      expectCode((manifest) => { manifest.dataFile = dataFile; }, 'MANIFEST_FIELD_INVALID');
    }
    expectCode((manifest) => { manifest.dataFile = 'modules/template.db'; }, 'MANIFEST_FIELD_INVALID');
    expectCode((manifest) => { manifest.id = 'other'; }, 'MODULE_ID_MISMATCH');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('node 2: template discovery, real gateway, slots, persistent enable, disable, uninstall and backed-up purge', async (t) => {
  const dataDir = tempDataDir(t);
  copyTemplate(dataDir);
  const first = await start(t, dataDir);

  assert.equal((await request(first, '/api/v1/modules')).status, 401);
  assert.equal((await request(first, '/api/v1/slots')).status, 401);
  assert.equal((await request(first, '/api/v1/modules/example/enable', { method: 'POST' })).status, 401);
  assert.equal((await request(first, '/api/v1/m/example/notes')).status, 401);
  const status = await request(first, '/setup/status');
  const credentialOnDisk = fs.readFileSync(first.setupCredentialPath, 'utf8').trim();
  assert.equal(status.body.setupRequired, true);
  assert.equal(status.body.setupCredentialFile, first.setupCredentialPath);
  assert.equal(status.body.credential, undefined);
  assert.equal(status.text.includes(credentialOnDisk), false);

  const token = await authenticate(first);
  let list = await request(first, '/api/v1/modules', { token });
  assert.equal(list.status, 200);
  let example = moduleByName(list.body, 'example');
  assert.equal(example.state, 'discovered');
  assert.equal(example.active, false);
  assert.equal(list.body.maxEnabled, 4);
  assert.equal(list.body.enabledCount, 0);
  assert.deepEqual((await request(first, '/api/v1/slots', { token })).body, { slots: [] });
  assert.equal(fs.existsSync(path.join(dataDir, 'modules', 'example.db')), false);

  const enabled = await request(first, '/api/v1/modules/example/enable', { method: 'POST', token });
  assert.equal(enabled.status, 200);
  assert.equal(enabled.body.module.state, 'enabled');
  assert.equal(enabled.body.module.active, true);
  const enabledList = (await request(first, '/api/v1/modules', { token })).body;
  assert.equal(enabledList.enabledCount, 1);
  assert.equal(moduleByName(enabledList, 'example').state, 'enabled');
  assert.equal(moduleByName(enabledList, 'example').error, null);

  const slots = (await request(first, '/api/v1/slots', { token })).body.slots;
  assert.deepEqual(
    slots.map((slot) => slot.slot),
    ['nav.primary', 'page.example', 'settings.section.example', 'dashboard.widget'],
  );
  assert.ok(slots.every((slot) => slot.moduleId === 'example'));
  assert.deepEqual(slots.map((slot) => slot.id), ['example.nav', 'example.page', 'example.settings', 'example.widget']);

  assert.equal((await request(first, '/api/v1/m/example/notes')).status, 401);
  assert.deepEqual((await request(first, '/api/v1/m/example/notes', { token })).body, { notes: [] });
  const note = await request(first, '/api/v1/m/example/notes', {
    method: 'POST', token, body: { body: '一条真实的验收记录' },
  });
  assert.equal(note.status, 201);
  assert.equal(note.body.note.body, '一条真实的验收记录');
  assert.equal((await request(first, '/api/v1/m/example/notes', { token })).body.notes.length, 1);

  const moduleDbPath = path.join(dataDir, 'modules', 'example.db');
  assert.equal(fs.existsSync(moduleDbPath), true);
  let moduleDb = new DatabaseSync(moduleDbPath, { readOnly: true });
  assert.equal(moduleDb.prepare('SELECT COUNT(*) AS count FROM example_notes').get().count, 1);
  moduleDb.close();
  let coreDb = new DatabaseSync(first.coreDbPath, { readOnly: true });
  assert.equal(coreDb.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'example_notes'").get().count, 0);
  assert.equal(coreDb.prepare('SELECT COUNT(*) AS count FROM module_migrations WHERE module_id = ?').get('example').count, 1);
  assert.equal(coreDb.prepare('SELECT state FROM modules WHERE id = ?').get('example').state, 'enabled');
  coreDb.close();

  await first.close();
  const second = await start(t, dataDir);
  list = await request(second, '/api/v1/modules', { token });
  example = moduleByName(list.body, 'example');
  assert.equal(example.state, 'enabled');
  assert.equal(example.active, true);
  assert.equal((await request(second, '/api/v1/slots', { token })).body.slots.length, 4);
  assert.equal((await request(second, '/api/v1/m/example/notes', { token })).body.notes[0].body, '一条真实的验收记录');

  const disabled = await request(second, '/api/v1/modules/example/disable', { method: 'POST', token });
  assert.equal(disabled.status, 200);
  assert.equal(disabled.body.module.state, 'disabled');
  assert.equal(disabled.body.module.active, false);
  assert.equal(disabled.body.module.runtimePhase, null);
  assert.deepEqual(disabled.body.cleanupErrors, []);
  assert.equal((await request(second, '/api/v1/m/example/notes', { token })).status, 404);
  assert.deepEqual((await request(second, '/api/v1/slots', { token })).body.slots, []);
  assert.equal(fs.existsSync(moduleDbPath), true);
  assert.equal((await request(second, '/api/v1/modules', { token })).body.enabledCount, 0);
  moduleDb = new DatabaseSync(moduleDbPath, { readOnly: true });
  assert.equal(moduleDb.prepare('SELECT COUNT(*) AS count FROM example_notes').get().count, 1);
  moduleDb.close();
  coreDb = new DatabaseSync(second.coreDbPath, { readOnly: true });
  assert.equal(coreDb.prepare('SELECT COUNT(*) AS count FROM module_migrations WHERE module_id = ?').get('example').count, 1);
  coreDb.close();

  assert.equal((await request(second, '/api/v1/modules/example/enable', { method: 'POST', token })).status, 200);
  assert.equal((await request(second, '/api/v1/m/example/notes', { token })).body.notes.length, 1);
  const uninstalled = await request(second, '/api/v1/modules/example/uninstall', { method: 'POST', token });
  assert.equal(uninstalled.status, 200);
  assert.equal(uninstalled.body.dataRetained, true);
  assert.equal(uninstalled.body.module.state, 'discovered');
  assert.equal(uninstalled.body.module.active, false);
  assert.equal((await request(second, '/api/v1/m/example/notes', { token })).status, 404);
  assert.deepEqual((await request(second, '/api/v1/slots', { token })).body.slots, []);
  assert.equal(fs.existsSync(moduleDbPath), true);
  coreDb = new DatabaseSync(second.coreDbPath, { readOnly: true });
  assert.equal(coreDb.prepare('SELECT COUNT(*) AS count FROM module_migrations WHERE module_id = ?').get('example').count, 1);
  coreDb.close();

  const prepareWhileEnabled = await request(second, '/api/v1/modules/example/enable', { method: 'POST', token });
  assert.equal(prepareWhileEnabled.status, 200);
  const blockedPurge = await request(second, '/api/v1/modules/example/purge/prepare', { method: 'POST', token });
  assert.equal(blockedPurge.status, 409);
  assert.equal(blockedPurge.body.error.code, 'MODULE_ENABLED');
  assert.equal((await request(second, '/api/v1/modules/example/disable', { method: 'POST', token })).status, 200);
  assert.equal((await request(second, '/api/v1/modules/example/uninstall', { method: 'POST', token })).status, 200);

  const prepare = await request(second, '/api/v1/modules/example/purge/prepare', { method: 'POST', token });
  assert.equal(prepare.status, 200);
  assert.match(prepare.body.confirmationToken, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(prepare.body.moduleId, 'example');
  assert.equal(fs.existsSync(moduleDbPath), true, 'preparing purge must not delete data');
  const missingConfirmation = await request(second, '/api/v1/modules/example/purge', { method: 'POST', token, body: {} });
  assert.equal(missingConfirmation.status, 400);
  assert.equal(missingConfirmation.body.error.code, 'PURGE_CONFIRMATION_REQUIRED');
  const wrongModule = await request(second, '/api/v1/modules/example/purge', {
    method: 'POST', token, body: { confirmationToken: prepare.body.confirmationToken, confirmModuleId: 'another' },
  });
  assert.equal(wrongModule.status, 400);
  assert.equal(wrongModule.body.error.code, 'PURGE_CONFIRMATION_REQUIRED');
  const badToken = await request(second, '/api/v1/modules/example/purge', {
    method: 'POST', token, body: { confirmationToken: 'not-issued', confirmModuleId: 'example' },
  });
  assert.equal(badToken.status, 409);
  assert.equal(badToken.body.error.code, 'PURGE_CONFIRMATION_INVALID');
  const purged = await request(second, '/api/v1/modules/example/purge', {
    method: 'POST', token,
    body: { confirmationToken: prepare.body.confirmationToken, confirmModuleId: 'example' },
  });
  assert.equal(purged.status, 200);
  assert.equal(purged.body.purged, true);
  assert.equal(purged.body.backupIntegrity, 'ok');
  assert.equal(purged.body.module.state, 'discovered');
  assert.ok(purged.body.backupPath.startsWith(path.join(dataDir, 'backups', 'module-purge')));
  assert.equal(fs.existsSync(purged.body.backupPath), true);
  for (const suffix of ['', '-wal', '-shm']) assert.equal(fs.existsSync(`${moduleDbPath}${suffix}`), false);
  const backup = new DatabaseSync(purged.body.backupPath, { readOnly: true });
  assert.equal(backup.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.equal(backup.prepare('SELECT COUNT(*) AS count FROM example_notes').get().count, 1);
  assert.equal(backup.prepare('SELECT body FROM example_notes').get().body, '一条真实的验收记录');
  backup.close();
  coreDb = new DatabaseSync(second.coreDbPath, { readOnly: true });
  assert.equal(coreDb.prepare('SELECT COUNT(*) AS count FROM module_migrations WHERE module_id = ?').get('example').count, 0);
  coreDb.close();
  const reusedTicket = await request(second, '/api/v1/modules/example/purge', {
    method: 'POST', token,
    body: { confirmationToken: prepare.body.confirmationToken, confirmModuleId: 'example' },
  });
  assert.equal(reusedTicket.status, 409);
  assert.equal(reusedTicket.body.error.code, 'PURGE_CONFIRMATION_INVALID');
  assert.equal((await request(second, '/api/v1/m/example/notes', { token })).status, 404);
  assert.deepEqual((await request(second, '/api/v1/slots', { token })).body.slots, []);
});

test('node 2: four enabled slots are enforced by state and released by disable', async (t) => {
  const dataDir = tempDataDir(t);
  const ids = ['mod-one', 'mod-two', 'mod-three', 'mod-four', 'mod-five'];
  for (const id of ids) writeModule(dataDir, id);
  const runtime = await start(t, dataDir);
  const token = await authenticate(runtime);
  assert.equal((await request(runtime, '/api/v1/modules/discover', { method: 'POST', token })).body.modules.length, 5);

  for (const id of ids.slice(0, 4)) {
    const response = await request(runtime, `/api/v1/modules/${id}/enable`, { method: 'POST', token });
    assert.equal(response.status, 200, `${id} should occupy one of the four slots`);
    assert.equal(response.body.module.state, 'enabled');
    assert.equal((await request(runtime, `/api/v1/m/${id}/ping`, { token })).body.module, id);
  }
  let list = (await request(runtime, '/api/v1/modules', { token })).body;
  assert.equal(list.enabledCount, 4);
  assert.equal(list.maxEnabled, 4);
  assert.equal(list.modules.filter((item) => item.state === 'enabled').length, 4);
  assert.equal((await request(runtime, '/api/v1/slots', { token })).body.slots.length, 4);

  const rejected = await request(runtime, '/api/v1/modules/mod-five/enable', { method: 'POST', token });
  assert.equal(rejected.status, 409);
  assert.equal(rejected.body.error.code, 'MODULE_LIMIT_REACHED');
  list = (await request(runtime, '/api/v1/modules', { token })).body;
  assert.equal(list.enabledCount, 4);
  assert.equal(moduleByName(list, 'mod-five').state, 'discovered');
  assert.equal(moduleByName(list, 'mod-five').active, false);
  assert.equal(moduleByName(list, 'mod-five').error, null);
  assert.equal(fs.existsSync(path.join(dataDir, 'modules', 'mod-five.db')), false);
  assert.equal((await request(runtime, '/api/v1/m/mod-five/ping', { token })).status, 404);

  assert.equal((await request(runtime, '/api/v1/modules/mod-two/disable', { method: 'POST', token })).status, 200);
  list = (await request(runtime, '/api/v1/modules', { token })).body;
  assert.equal(list.enabledCount, 3);
  assert.equal(moduleByName(list, 'mod-two').state, 'disabled');
  assert.equal((await request(runtime, '/api/v1/m/mod-two/ping', { token })).status, 404);

  const accepted = await request(runtime, '/api/v1/modules/mod-five/enable', { method: 'POST', token });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.module.state, 'enabled');
  assert.equal(accepted.body.module.active, true);
  list = (await request(runtime, '/api/v1/modules', { token })).body;
  assert.equal(list.enabledCount, 4);
  assert.deepEqual(
    list.modules.filter((item) => item.state === 'enabled').map((item) => item.id),
    ['mod-five', 'mod-four', 'mod-one', 'mod-three'],
  );
  assert.equal((await request(runtime, '/api/v1/m/mod-five/ping', { token })).body.module, 'mod-five');
  const slots = (await request(runtime, '/api/v1/slots', { token })).body.slots;
  assert.deepEqual(new Set(slots.map((slot) => slot.moduleId)), new Set(['mod-one', 'mod-three', 'mod-four', 'mod-five']));

  // A disabled module still occupies no runtime slot, while five rows remain registered.
  list = (await request(runtime, '/api/v1/modules', { token })).body;
  assert.equal(list.modules.length, 5);
  assert.equal(moduleByName(list, 'mod-two').active, false);
  assert.equal((await request(runtime, '/api/v1/slots', { token })).body.slots.some((slot) => slot.moduleId === 'mod-two'), false);
});

test('node 2: invalid modules are isolated, bad contract is refused, and live discovery plus enable-time identity checks work', async (t) => {
  const dataDir = tempDataDir(t);
  writeModule(dataDir, 'survivor');
  fs.mkdirSync(path.join(dataDir, 'modules', 'bad-missing'), { recursive: true });
  const jsonDir = path.join(dataDir, 'modules', 'bad-json');
  fs.mkdirSync(jsonDir, { recursive: true });
  fs.writeFileSync(path.join(jsonDir, 'manifest.json'), '{not-valid-json');
  writeModule(dataDir, 'bad-identity');
  editManifest(dataDir, 'bad-identity', (manifest) => {
    manifest.id = 'different-id';
    manifest.apiPrefix = '/api/v1/m/different-id';
    manifest.dataFile = 'modules/different-id.db';
  });
  writeModule(dataDir, 'bad-core', { manifest: { core: '^2.0.0' } });
  writeModule(dataDir, 'bad-slot', { manifest: { uiSlots: ['nav.primary', 'page.other'] } });
  writeModule(dataDir, 'bad-datafile');
  editManifest(dataDir, 'bad-datafile', (manifest) => { manifest.dataFile = '../modules/bad-datafile.db'; });
  writeModule(dataDir, 'bad-entry');
  fs.rmSync(path.join(dataDir, 'modules', 'bad-entry', 'server', 'index.js'));
  writeModule(dataDir, 'bad-migration');
  fs.rmSync(path.join(dataDir, 'modules', 'bad-migration', 'migrations', '001_init.sql'));

  const runtime = await start(t, dataDir);
  const token = await authenticate(runtime);
  let list = (await request(runtime, '/api/v1/modules', { token })).body;
  const expectedErrors = {
    'bad-missing': 'MANIFEST_INVALID',
    'bad-json': 'MANIFEST_INVALID',
    'bad-identity': 'MODULE_ID_MISMATCH',
    'bad-core': 'INCOMPATIBLE_CORE',
    'bad-slot': 'SLOT_NOT_ALLOWED',
    'bad-datafile': 'MANIFEST_FIELD_INVALID',
    'bad-entry': 'MODULE_ENTRY_MISSING',
    'bad-migration': 'MODULE_MIGRATION_MISSING',
  };
  assert.equal(list.modules.length, 9);
  for (const [id, code] of Object.entries(expectedErrors)) {
    const entry = moduleByName(list, id);
    assert.equal(entry.state, 'invalid', `${id} must be invalid`);
    assert.equal(entry.active, false);
    assert.ok(entry.error.includes(code), `${id} error should include ${code}: ${entry.error}`);
    const enable = await request(runtime, `/api/v1/modules/${id}/enable`, { method: 'POST', token });
    assert.equal(enable.status, 409, `${id} cannot be enabled`);
    assert.equal(enable.body.error.code, 'MODULE_INVALID');
    assert.ok(enable.body.error.message.includes(code));
  }
  assert.equal(list.enabledCount, 0);
  assert.equal(moduleByName(list, 'survivor').state, 'discovered');
  assert.equal((await request(runtime, '/api/v1/modules/survivor/enable', { method: 'POST', token })).status, 200);
  assert.equal((await request(runtime, '/api/v1/m/survivor/ping', { token })).body.module, 'survivor');
  assert.equal((await request(runtime, '/api/v1/slots', { token })).body.slots.length, 1);

  // Adding a directory while the host is running requires an explicit local rescan.
  writeModule(dataDir, 'late-one');
  assert.equal(moduleByName((await request(runtime, '/api/v1/modules', { token })).body, 'survivor').state, 'enabled');
  const discovered = await request(runtime, '/api/v1/modules/discover', { method: 'POST', token });
  assert.equal(discovered.status, 200);
  assert.equal(moduleByName(discovered.body, 'late-one').state, 'discovered');
  assert.equal((await request(runtime, '/api/v1/modules/late-one/enable', { method: 'POST', token })).status, 200);
  assert.equal((await request(runtime, '/api/v1/m/late-one/ping', { token })).body.module, 'late-one');

  // Changing the registered identity cannot be used to enable a mismatched module.
  assert.equal((await request(runtime, '/api/v1/modules/late-one/disable', { method: 'POST', token })).status, 200);
  const rawDb = new DatabaseSync(runtime.coreDbPath);
  rawDb.prepare('UPDATE modules SET api_prefix = ? WHERE id = ?').run('/api/v1/m/tampered', 'late-one');
  rawDb.close();
  const mismatch = await request(runtime, '/api/v1/modules/late-one/enable', { method: 'POST', token });
  assert.equal(mismatch.status, 409);
  assert.equal(mismatch.body.error.code, 'MODULE_MANIFEST_MISMATCH');
  list = (await request(runtime, '/api/v1/modules', { token })).body;
  assert.equal(moduleByName(list, 'late-one').state, 'invalid');
  assert.equal(moduleByName(list, 'late-one').active, false);
  assert.ok(moduleByName(list, 'late-one').error.includes('MODULE_MANIFEST_MISMATCH'));
  assert.equal((await request(runtime, '/api/v1/m/survivor/ping', { token })).body.module, 'survivor');
  assert.equal(moduleByName(list, 'survivor').active, true);
});

test('node 2: provider state, fresh service lookup, request draining, and real cleanup of timers, listeners and handles', async (t) => {
  const dataDir = tempDataDir(t);
  const events = [];
  const emitter = new EventEmitter();
  emitter.setMaxListeners(20);
  const registry = {
    events,
    emitter,
    fdFile: path.join(dataDir, 'provider-handle.txt'),
    generation: 0,
    providers: [],
    badDisposed: false,
    flakyDisposed: false,
  };
  const previousRegistry = globalThis.__cadenceNode2;
  globalThis.__cadenceNode2 = registry;
  t.after(() => {
    if (previousRegistry === undefined) delete globalThis.__cadenceNode2;
    else globalThis.__cadenceNode2 = previousRegistry;
    emitter.removeAllListeners();
  });

  const providerServer = [
    "import fs from 'node:fs';",
    'export function register(ctx) {',
    '  const g = globalThis.__cadenceNode2;',
    '  const state = { generation: ++g.generation, reads: 0, ticks: 0, slowStarted: false, releaseSlow: null, fd: null, disposed: false };',
    '  g.providers.push(state);',
    '  state.fd = fs.openSync(g.fdFile, "w+");',
    '  const timer = setInterval(() => { state.ticks++; }, 20);',
    '  state.timer = timer;',
    '  const onProbe = () => {};',
    '  state.listener = onProbe;',
    '  g.emitter.on("probe", onProbe);',
    '  ctx.services.provide("probe.cap", {',
    '    generation: state.generation,',
    '    read() { state.reads++; return { generation: state.generation, value: state.reads }; },',
    '  });',
    '  ctx.router.get("/slow", async () => {',
    '    state.slowStarted = true;',
    '    await new Promise((resolve) => { state.releaseSlow = resolve; });',
    '    g.events.push("slow-response");',
    '    return { generation: state.generation, completed: true };',
    '  });',
    '  ctx.onDispose(() => {',
    '    g.events.push("server-ondispose-a");',
    '    g.emitter.off("probe", onProbe);',
    '    clearInterval(timer);',
    '  });',
    '  ctx.onDispose(() => {',
    '    g.events.push("server-ondispose-b");',
    '    fs.closeSync(state.fd);',
    '    state.fdClosed = true;',
    '  });',
    '  return () => { g.events.push("server-result"); state.disposed = true; };',
    '}',
  ].join('\n');
  const providerClient = [
    'export function register(ctx) {',
    '  const g = globalThis.__cadenceNode2;',
    '  ctx.slot.register("nav.primary", { id: "probe.nav", label: "巡检", title: "运行期巡检", description: "资源释放验收", order: 1 });',
    '  ctx.slot.register("dashboard.widget", { id: "probe.widget", label: "巡检卡片", title: "运行期巡检", description: "资源释放验收", order: 1 });',
    '  ctx.onDispose(() => g.events.push("client-ondispose"));',
    '  return () => g.events.push("client-result");',
    '}',
  ].join('\n');
  writeModule(dataDir, 'probe-provider', {
    manifest: { provides: ['probe.cap'], uiSlots: ['nav.primary', 'dashboard.widget'] },
    server: providerServer,
    client: providerClient,
  });
  const consumerServer = [
    'export function register(ctx) {',
    '  ctx.router.get("/call", async () => {',
    '    const service = ctx.services.get("probe.cap");',
    '    return service.read();',
    '  });',
    '  ctx.router.get("/flaky-call", async () => ctx.services.get("probe.flaky").read());',
    '  ctx.router.get("/undeclared", async () => ctx.services.get("unowned.service").read());',
    '}',
  ].join('\n');
  writeModule(dataDir, 'probe-consumer', {
    manifest: { consumes: ['probe.cap', 'probe.flaky'] },
    server: consumerServer,
    client: 'export function register() {}',
  });
  const undeclaredServer = [
    'export function register(ctx) {',
    '  ctx.services.provide("probe.unallowed", { read() { return 1; } });',
    '}',
  ].join('\n');
  writeModule(dataDir, 'probe-undeclared', {
    manifest: { uiSlots: [] },
    server: undeclaredServer,
    client: 'export function register() {}',
  });
  const flakyServer = [
    'export function register(ctx) {',
    '  const g = globalThis.__cadenceNode2;',
    '  ctx.services.provide("probe.flaky", { read() { return 1; } });',
    '  ctx.onDispose(() => { g.flakyDisposed = true; });',
    '  ctx.router.get("/never", async () => ({ unreachable: true }));',
    '}',
  ].join('\n');
  const flakyClient = [
    'export function register(ctx) {',
    '  ctx.slot.register("dashboard.widget", { id: "flaky.widget", label: "坏模块", title: "坏模块", description: "不应出现", order: 99 });',
    '  throw new Error("client exploded intentionally");',
    '}',
  ].join('\n');
  writeModule(dataDir, 'probe-flaky', {
    manifest: { provides: ['probe.flaky'], uiSlots: ['dashboard.widget'] },
    server: flakyServer,
    client: flakyClient,
  });

  const runtime = await start(t, dataDir);
  const token = await authenticate(runtime);
  const providerRow = runtime.modules.runtimes.get('probe-provider');
  assert.equal(providerRow, undefined);

  const enabledConsumer = await request(runtime, '/api/v1/modules/probe-consumer/enable', { method: 'POST', token });
  assert.equal(enabledConsumer.status, 200);
  const unavailable = await request(runtime, '/api/v1/m/probe-consumer/call', { token });
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.body.error.code, 'SERVICE_UNAVAILABLE');
  const undeclared = await request(runtime, '/api/v1/m/probe-consumer/undeclared', { token });
  assert.equal(undeclared.status, 403);
  assert.equal(undeclared.body.error.code, 'SERVICE_NOT_DECLARED');

  assert.equal(emitter.listenerCount('probe'), 0);
  const enabledProvider = await request(runtime, '/api/v1/modules/probe-provider/enable', { method: 'POST', token });
  assert.equal(enabledProvider.status, 200);
  let state = registry.providers[0];
  assert.ok(state);
  assert.equal(emitter.listenerCount('probe'), 1);
  assert.equal(state.timer._destroyed, false);
  assert.doesNotThrow(() => fs.fstatSync(state.fd));
  await waitFor(() => state.ticks > 0, 'provider interval ticks');
  const slotsWhileEnabled = (await request(runtime, '/api/v1/slots', { token })).body.slots;
  assert.ok(slotsWhileEnabled.some((slot) => slot.id === 'probe.nav'));
  assert.ok(slotsWhileEnabled.some((slot) => slot.id === 'probe.widget'));

  const callOne = await request(runtime, '/api/v1/m/probe-consumer/call', { token });
  const callTwo = await request(runtime, '/api/v1/m/probe-consumer/call', { token });
  assert.deepEqual(callOne.body, { generation: 1, value: 1 });
  assert.deepEqual(callTwo.body, { generation: 1, value: 2 });

  // A live request holds draining open. During draining, no new request gets
  // through, provider lookups fail explicitly, and dispose has not run yet.
  const slowPromise = request(runtime, '/api/v1/m/probe-provider/slow', { token });
  await waitFor(() => state.slowStarted, 'slow handler to start');
  const disablePromise = request(runtime, '/api/v1/modules/probe-provider/disable', { method: 'POST', token });
  await waitFor(() => runtime.modules.runtimes.get('probe-provider')?.phase === 'draining', 'provider draining');
  assert.equal(state.disposed, false);
  assert.equal(emitter.listenerCount('probe'), 1);
  assert.equal((await request(runtime, '/api/v1/m/probe-provider/slow', { token })).status, 404);
  const duringDrain = await request(runtime, '/api/v1/m/probe-consumer/call', { token });
  assert.equal(duringDrain.status, 503);
  assert.equal(duringDrain.body.error.code, 'SERVICE_UNAVAILABLE');
  state.releaseSlow();
  const slow = await slowPromise;
  assert.equal(slow.status, 200);
  assert.deepEqual(slow.body, { generation: 1, completed: true });
  const disabled = await disablePromise;
  assert.equal(disabled.status, 200);
  assert.equal(disabled.body.module.state, 'disabled');
  assert.equal(disabled.body.module.active, false);
  assert.equal(disabled.body.module.runtimePhase, null);
  assert.deepEqual(disabled.body.cleanupErrors, []);
  assert.equal(state.disposed, true);
  assert.equal(state.timer._destroyed, true);
  assert.equal(state.fdClosed, true);
  assert.throws(() => fs.fstatSync(state.fd));
  assert.equal(emitter.listenerCount('probe'), 0);
  const ticksAfterDisable = state.ticks;
  await new Promise((resolve) => setTimeout(resolve, 70));
  assert.equal(state.ticks, ticksAfterDisable);
  assert.deepEqual(events.slice(-6), [
    'slow-response',
    'client-result',
    'client-ondispose',
    'server-result',
    'server-ondispose-b',
    'server-ondispose-a',
  ]);
  assert.equal(runtime.modules.serviceProviders.has('probe.cap'), false);
  assert.equal((await request(runtime, '/api/v1/slots', { token })).body.slots.some((slot) => slot.moduleId === 'probe-provider'), false);
  const afterDisable = await request(runtime, '/api/v1/m/probe-consumer/call', { token });
  assert.equal(afterDisable.status, 503);
  assert.equal(afterDisable.body.error.code, 'SERVICE_UNAVAILABLE');
  assert.equal((await request(runtime, '/api/v1/m/probe-consumer/flaky-call', { token })).body.error.code, 'SERVICE_UNAVAILABLE');

  // Re-enabling constructs a new provider value. The consumer calls get each
  // time, so it sees the new generation rather than a cached old instance.
  assert.equal((await request(runtime, '/api/v1/modules/probe-provider/enable', { method: 'POST', token })).status, 200);
  state = registry.providers[1];
  assert.ok(state);
  assert.equal(registry.providers.length, 2);
  assert.equal(state.generation, 2);
  const afterRestart = await request(runtime, '/api/v1/m/probe-consumer/call', { token });
  assert.equal(afterRestart.status, 200);
  assert.deepEqual(afterRestart.body, { generation: 2, value: 1 });
  assert.equal((await request(runtime, '/api/v1/modules/probe-undeclared/enable', { method: 'POST', token })).status, 403);
  let list = (await request(runtime, '/api/v1/modules', { token })).body;
  assert.equal(moduleByName(list, 'probe-undeclared').state, 'invalid');
  assert.ok(moduleByName(list, 'probe-undeclared').error.includes('SERVICE_NOT_DECLARED'));

  // Failing during client registration rolls back the server's service,
  // routes and onDispose hook, and never publishes its declared slot.
  const flaky = await request(runtime, '/api/v1/modules/probe-flaky/enable', { method: 'POST', token });
  assert.equal(flaky.status, 422);
  assert.equal(flaky.body.error.code, 'MODULE_ENABLE_FAILED');
  assert.match(flaky.body.error.message, /client exploded intentionally/);
  assert.equal(registry.flakyDisposed, true);
  assert.equal(runtime.modules.serviceProviders.has('probe.flaky'), false);
  list = (await request(runtime, '/api/v1/modules', { token })).body;
  assert.equal(moduleByName(list, 'probe-flaky').state, 'invalid');
  assert.equal(moduleByName(list, 'probe-flaky').active, false);
  assert.ok(moduleByName(list, 'probe-flaky').error.includes('client exploded intentionally'));
  assert.equal((await request(runtime, '/api/v1/slots', { token })).body.slots.some((slot) => slot.moduleId === 'probe-flaky'), false);
  const flakyCall = await request(runtime, '/api/v1/m/probe-consumer/flaky-call', { token });
  assert.equal(flakyCall.status, 503);
  assert.equal(flakyCall.body.error.code, 'SERVICE_UNAVAILABLE');
  // The re-enabled provider has its own handler state. Release that new slow
  // request as well so the final graceful shutdown has nothing left in flight.
  const secondSlowPromise = request(runtime, '/api/v1/m/probe-provider/slow', { token });
  await waitFor(() => state.slowStarted, 're-enabled provider slow handler to start');
  state.releaseSlow();
  assert.equal((await secondSlowPromise).status, 200);

  // Graceful shutdown also drains and disposes active modules, while keeping
  // their persisted state enabled for the next startup.
  await runtime.close();
  assert.equal(state.disposed, true);
  assert.equal(state.timer._destroyed, true);
  assert.equal(state.fdClosed, true);
  assert.equal(emitter.listenerCount('probe'), 0);
});

test('node 2: migration 002 upgrades an existing node 1 core database without touching earlier data', async (t) => {
  const dataDir = tempDataDir(t);
  const legacyMigrations = path.join(dataDir, 'legacy-migrations');
  fs.mkdirSync(legacyMigrations, { recursive: true });
  const coreMigrations = path.join(ROOT, 'packages', 'kernel', 'migrations');
  fs.copyFileSync(
    path.join(coreMigrations, '001_core_auth.sql'),
    path.join(legacyMigrations, '001_core_auth.sql'),
  );

  const legacy = openCoreDatabase(dataDir, { migrationsDir: legacyMigrations });
  const createdAt = '2026-01-02T03:04:05.000Z';
  legacy.db.prepare(
    'INSERT INTO users(id, username, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
  ).run('legacy-user', '旧节点账号', 'legacy-password-hash', createdAt, createdAt);
  legacy.close();

  const runtime = await start(t, dataDir);
  assert.equal((await request(runtime, '/health')).status, 200);
  assert.equal(runtime.db.prepare('SELECT COUNT(*) AS count FROM modules').get().count, 0);
  assert.equal(runtime.db.prepare('SELECT COUNT(*) AS count FROM module_migrations').get().count, 0);
  await runtime.close();

  const upgraded = new DatabaseSync(runtime.coreDbPath, { readOnly: true });
  assert.deepEqual(
    upgraded.prepare('SELECT version FROM schema_version ORDER BY version').all().map((row) => row.version),
    [1, 2],
  );
  assert.deepEqual(
    { ...upgraded.prepare('SELECT username, password_hash, created_at FROM users WHERE id = ?').get('legacy-user') },
    { username: '旧节点账号', password_hash: 'legacy-password-hash', created_at: createdAt },
  );
  const tableNames = new Set(
    upgraded.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name),
  );
  for (const expected of ['users', 'sessions', 'modules', 'module_migrations', 'schema_version']) {
    assert.equal(tableNames.has(expected), true, `upgrade should provide ${expected}`);
  }
  upgraded.close();
});

test('node 2: applied module migrations are immutable and a rejected change leaves module data intact', async (t) => {
  const dataDir = tempDataDir(t);
  const moduleDir = copyTemplate(dataDir);
  const runtime = await start(t, dataDir);
  const token = await authenticate(runtime);
  assert.equal((await request(runtime, '/api/v1/modules/example/enable', { method: 'POST', token })).status, 200);
  const created = await request(runtime, '/api/v1/m/example/notes', {
    method: 'POST', token, body: { body: '迁移检查不能擦除这条记录' },
  });
  assert.equal(created.status, 201);
  assert.equal((await request(runtime, '/api/v1/modules/example/disable', { method: 'POST', token })).status, 200);

  const migrationPath = path.join(moduleDir, 'migrations', '001_init.sql');
  const originalMigration = fs.readFileSync(migrationPath, 'utf8');
  fs.appendFileSync(migrationPath, '\n-- changing history must be rejected\n');
  const refused = await request(runtime, '/api/v1/modules/example/enable', { method: 'POST', token });
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, 'MIGRATION_HISTORY_MISMATCH');
  const invalid = moduleByName((await request(runtime, '/api/v1/modules', { token })).body, 'example');
  assert.equal(invalid.state, 'invalid');
  assert.equal(invalid.active, false);
  assert.ok(invalid.error.includes('MIGRATION_HISTORY_MISMATCH'));
  assert.equal((await request(runtime, '/api/v1/m/example/notes', { token })).status, 404);

  const unchanged = new DatabaseSync(path.join(dataDir, 'modules', 'example.db'), { readOnly: true });
  assert.equal(unchanged.prepare('SELECT body FROM example_notes').get().body, '迁移检查不能擦除这条记录');
  unchanged.close();
  const core = new DatabaseSync(runtime.coreDbPath, { readOnly: true });
  const history = core.prepare('SELECT filename, checksum FROM module_migrations WHERE module_id = ?').get('example');
  assert.equal(history.filename, '001_init.sql');
  assert.equal(history.checksum.length, 64);
  core.close();

  // Restoring the original bytes makes the module discoverable again without
  // replaying or deleting its already-applied migration or business data.
  fs.writeFileSync(migrationPath, originalMigration);
  assert.equal((await request(runtime, '/api/v1/modules/discover', { method: 'POST', token })).status, 200);
  const rediscovered = moduleByName((await request(runtime, '/api/v1/modules', { token })).body, 'example');
  assert.equal(rediscovered.state, 'discovered');
  assert.equal((await request(runtime, '/api/v1/modules/example/enable', { method: 'POST', token })).status, 200);
  const afterRestore = await request(runtime, '/api/v1/m/example/notes', { token });
  assert.equal(afterRestore.status, 200);
  assert.deepEqual(afterRestore.body.notes.map((note) => note.body), ['迁移检查不能擦除这条记录']);
});
