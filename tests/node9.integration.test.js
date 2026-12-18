import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startCadenceHost } from '../packages/kernel/src/app.js';

const PASSWORD = 'node9 module reload acceptance passphrase';
const quietLogger = { debug() {}, info() {}, warn() {}, error() {} };

function writeModule(dataDir, marker) {
  const root = path.join(dataDir, 'modules', 'probe');
  fs.mkdirSync(path.join(root, 'migrations'), { recursive: true });
  fs.mkdirSync(path.join(root, 'server'), { recursive: true });
  fs.mkdirSync(path.join(root, 'client'), { recursive: true });
  fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({
    id: 'probe', name: 'Probe', version: '1.0.0', core: '^1.0.0',
    apiPrefix: '/api/v1/m/probe', dataFile: 'modules/probe.db',
    migrations: ['001_init.sql'], server: 'server/index.js', client: 'client/index.js',
    uiSlots: [], permissions: [], provides: [], consumes: [],
  }));
  fs.writeFileSync(path.join(root, 'migrations', '001_init.sql'),
    'CREATE TABLE probe_notes (id TEXT PRIMARY KEY, user_id TEXT NOT NULL);\n');
  fs.writeFileSync(path.join(root, 'server', 'index.js'), [
    'export function register(ctx) {',
    `  ctx.router.get('/marker', async () => ({ marker: '${marker}' }));`,
    '}',
    '',
  ].join('\n'));
  fs.writeFileSync(path.join(root, 'client', 'index.js'), 'export function register() {}\n');
}

async function start(dataDir) {
  return startCadenceHost({
    dataDir,
    port: 0,
    bcryptCost: 4,
    logger: false,
    moduleLogger: quietLogger,
  });
}

async function jsonRequest(origin, pathname, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${origin}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null, text };
}

test('a new host loads a changed module entry instead of an older cached import', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cadence-node9-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 60 }));
  writeModule(dataDir, 'first');

  const firstHost = await start(dataDir);
  let token;
  try {
    const credential = fs.readFileSync(firstHost.setupCredentialPath, 'utf8').trim();
    const setup = await jsonRequest(firstHost.origin, '/setup', {
      method: 'POST',
      body: { credential, username: '缓存回归账号', password: PASSWORD },
    });
    assert.equal(setup.status, 201, setup.text);
    token = setup.body.token;
    const enabled = await jsonRequest(firstHost.origin, '/api/v1/modules/probe/enable', {
      method: 'POST', token,
    });
    assert.equal(enabled.status, 200, enabled.text);
    const first = await jsonRequest(firstHost.origin, '/api/v1/m/probe/marker', { token });
    assert.equal(first.status, 200, first.text);
    assert.deepEqual(first.body, { marker: 'first' });
  } finally {
    await firstHost.close();
  }

  // Same path and same generation counter after restart; only fresh module URL
  // resolution makes Node evaluate the edited entry again.
  writeModule(dataDir, 'second');
  const secondHost = await start(dataDir);
  t.after(() => secondHost.close().catch(() => {}));
  try {
    const login = await jsonRequest(secondHost.origin, '/api/v1/auth/login', {
      method: 'POST',
      body: { username: '缓存回归账号', password: PASSWORD },
    });
    assert.equal(login.status, 200, login.text);
    const secondToken = login.body.token;
    const modules = await jsonRequest(secondHost.origin, '/api/v1/modules', { token: secondToken });
    assert.equal(modules.status, 200, modules.text);
    assert.equal(modules.body.modules.find(m => m.id === 'probe')?.state, 'enabled');
    const second = await jsonRequest(secondHost.origin, '/api/v1/m/probe/marker', { token: secondToken });
    assert.equal(second.status, 200, second.text);
    assert.deepEqual(second.body, { marker: 'second' });
  } finally {
    await secondHost.close();
    token = null;
  }
});
