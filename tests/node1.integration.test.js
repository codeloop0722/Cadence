import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { startCadenceHost } from '../packages/kernel/src/app.js';

const DAY = 24 * 60 * 60 * 1000;
const CREDENTIAL_PATTERN = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
const cleanup = new WeakMap();

function tempDataDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cadence-node1-'));
  let state = cleanup.get(t);
  if (!state) {
    state = { runtimes: [], dirs: [] };
    cleanup.set(t, state);
    t.after(async () => {
      for (const runtime of state.runtimes) await runtime.close();
      for (const item of state.dirs) fs.rmSync(item, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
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
    ...options,
  });
  cleanup.get(t).runtimes.push(runtime);
  return runtime;
}

async function request(runtime, pathname, options = {}) {
  const headers = { ...(options.headers ?? {}) };
  if (options.origin) headers.Origin = options.origin;
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body;
  if (options.body !== undefined) {
    if (!Object.keys(headers).some((name) => name.toLowerCase() === 'content-type')) {
      headers['Content-Type'] = 'application/json';
    }
    body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }
  const response = await fetch(`${runtime.origin}${pathname}`, {
    method: options.method ?? 'GET',
    headers,
    body,
  });
  const text = await response.text();
  let parsed = null;
  if (text.length > 0) {
    try { parsed = JSON.parse(text); } catch { parsed = null; }
  }
  return { status: response.status, headers: response.headers, body: parsed, text };
}

function revealHeaders(runtime) {
  return {
    origin: runtime.origin,
    headers: { 'X-Cadence-Setup-Reveal': '1' },
  };
}

async function reveal(runtime) {
  const result = await request(runtime, '/local/setup-credential/reveal', {
    method: 'POST',
    ...revealHeaders(runtime),
  });
  assert.equal(result.status, 200);
  return result.body.credential;
}

function openReadOnly(runtime) {
  return new DatabaseSync(runtime.coreDbPath, { readOnly: true });
}

test('node 1: loopback startup, first-run status, default-deny API, and local credential reveal', async (t) => {
  const dataDir = tempDataDir(t);
  const runtime = await start(t, dataDir);

  const address = runtime.app.server.address();
  assert.equal(address.address, '127.0.0.1');
  assert.ok(address.port > 0);
  assert.equal(runtime.origin, `http://127.0.0.1:${address.port}`);
  assert.equal(runtime.coreDbPath, path.join(dataDir, 'core.db'));
  assert.equal(runtime.setupCredentialPath, path.join(dataDir, 'setup-code.txt'));
  assert.equal(fs.existsSync(runtime.setupCredentialPath), true);
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(runtime.setupCredentialPath).mode & 0o777, 0o600);
  }

  const health = await request(runtime, '/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.body, { status: 'ok', service: 'cadence', apiVersion: 'v1' });
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');

  const status = await request(runtime, '/setup/status');
  assert.equal(status.status, 200);
  assert.equal(status.body.setupRequired, true);
  assert.equal(status.body.authenticated, false);
  assert.equal(status.body.user, null);
  assert.equal(status.body.setupCredentialFile, runtime.setupCredentialPath);
  assert.equal(status.headers.get('cache-control'), 'no-store');

  assert.equal((await request(runtime, '/api/v1/auth/me')).status, 401);
  assert.equal((await request(runtime, '/api/v1/auth/logout', { method: 'POST' })).status, 401);
  const unknown = await request(runtime, '/api/v1/not-a-route');
  assert.equal(unknown.status, 401);
  assert.equal(unknown.body.error.code, 'UNAUTHENTICATED');

  // CORS is an allow-list, not a wildcard.
  const allowed = await request(runtime, '/setup/status', { origin: runtime.origin });
  assert.equal(allowed.headers.get('access-control-allow-origin'), runtime.origin);
  const deniedOrigin = 'http://127.0.0.1:9';
  const denied = await request(runtime, '/setup/status', { origin: deniedOrigin });
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
  // The desktop renderer uses a custom scheme. It is trusted only when the
  // DSH host explicitly adds its origin, not merely because the scheme matches.
  const desktopOrigin = 'dsh-app://app';
  const deniedDesktop = await request(runtime, '/setup/status', { origin: desktopOrigin });
  assert.equal(deniedDesktop.headers.get('access-control-allow-origin'), null);
  const preflight = await fetch(`${runtime.origin}/local/setup-credential/reveal`, {
    method: 'OPTIONS',
    headers: {
      Origin: runtime.origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'x-cadence-setup-reveal',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), runtime.origin);
  assert.match(preflight.headers.get('access-control-allow-headers') ?? '', /x-cadence-setup-reveal/i);

  // Credential reveal requires both a trusted origin and explicit confirmation.
  const noOrigin = await request(runtime, '/local/setup-credential/reveal', {
    method: 'POST',
    headers: { 'X-Cadence-Setup-Reveal': '1' },
  });
  assert.equal(noOrigin.status, 403);
  assert.equal(noOrigin.body.error.code, 'UNTRUSTED_ORIGIN');
  const noConsent = await request(runtime, '/local/setup-credential/reveal', {
    method: 'POST',
    origin: runtime.origin,
  });
  assert.equal(noConsent.status, 403);
  assert.equal(noConsent.body.error.code, 'REVEAL_NOT_CONFIRMED');
  const wrongOrigin = await request(runtime, '/local/setup-credential/reveal', {
    method: 'POST',
    origin: deniedOrigin,
    headers: { 'X-Cadence-Setup-Reveal': '1' },
  });
  assert.equal(wrongOrigin.status, 403);
  const revealed = await request(runtime, '/local/setup-credential/reveal', {
    method: 'POST',
    ...revealHeaders(runtime),
  });
  assert.equal(revealed.status, 200);
  assert.match(revealed.body.credential, CREDENTIAL_PATTERN);
  assert.equal(revealed.body.filePath, runtime.setupCredentialPath);
  assert.equal(revealed.body.credential, fs.readFileSync(runtime.setupCredentialPath, 'utf8').trim());

  // DSH passes its desktop origin to Cadence's kernel. Both CORS reads and
  // preflight must accept that exact serialized origin, but no lookalike.
  const desktopRuntime = await start(t, tempDataDir(t), { allowedOrigins: [desktopOrigin] });
  const desktopStatus = await request(desktopRuntime, '/setup/status', { origin: desktopOrigin });
  assert.equal(desktopStatus.status, 200);
  assert.equal(desktopStatus.headers.get('access-control-allow-origin'), desktopOrigin);
  const desktopPreflight = await fetch(`${desktopRuntime.origin}/local/setup-credential/reveal`, {
    method: 'OPTIONS',
    headers: {
      Origin: desktopOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'x-cadence-setup-reveal',
    },
  });
  assert.equal(desktopPreflight.status, 204);
  assert.equal(desktopPreflight.headers.get('access-control-allow-origin'), desktopOrigin);
  for (const lookalike of ['dsh-app://other', 'dsh-app://app.example', 'dsh-app://user@app']) {
    const rejected = await request(desktopRuntime, '/setup/status', { origin: lookalike });
    assert.equal(rejected.headers.get('access-control-allow-origin'), null);
    const rejectedReveal = await request(desktopRuntime, '/local/setup-credential/reveal', {
      method: 'POST',
      origin: lookalike,
      headers: { 'X-Cadence-Setup-Reveal': '1' },
    });
    assert.equal(rejectedReveal.status, 403);
    assert.equal(rejectedReveal.body.error.code, 'UNTRUSTED_ORIGIN');
  }

  // The standalone HTML is served by the kernel, with its hashed JS asset.
  const html = await request(runtime, '/');
  assert.equal(html.status, 200);
  assert.match(html.headers.get('content-type') ?? '', /^text\/html/);
  assert.match(html.headers.get('content-security-policy') ?? '', /default-src 'self'/);
  assert.match(html.text, /<div id="root"><\/div>/);
  const assetPath = /src="(\/assets\/[^"]+\.js)"/.exec(html.text)?.[1];
  assert.ok(assetPath, 'built HTML should reference its JavaScript asset');
  const asset = await request(runtime, assetPath);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type') ?? '', /javascript/);
  assert.ok(asset.text.length > 1000);
  const missing = await request(runtime, '/api/v1/no-such-endpoint');
  assert.equal(missing.status, 401);
});

test('node 1: one-time setup, bcrypt storage, opaque sessions, logout and expiry', async (t) => {
  const dataDir = tempDataDir(t);
  let now = Date.parse('2026-12-18T02:00:00.000Z');
  const clock = () => now;
  const runtime = await start(t, dataDir, { now: clock, sessionTtlMs: 2 * DAY });
  const credential = await reveal(runtime);

  const wrong = await request(runtime, '/setup', {
    method: 'POST',
    body: { credential: 'AAAA-AAAA-AAAA-AAAA', username: '林', password: 'a strong local passphrase' },
  });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.error.code, 'INVALID_SETUP_CREDENTIAL');
  assert.equal(runtime.setupRequired(), true);

  const invalid = await request(runtime, '/setup', {
    method: 'POST',
    body: { credential, username: '林', password: 'short' },
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.error.code, 'INVALID_PASSWORD');
  assert.equal(runtime.setupRequired(), true);

  const tooLongPassword = await request(runtime, '/setup', {
    method: 'POST',
    body: { credential, username: '林', password: '密'.repeat(25) },
  });
  assert.equal(tooLongPassword.status, 400);
  assert.equal(tooLongPassword.body.error.code, 'INVALID_PASSWORD');

  const created = await request(runtime, '/setup', {
    method: 'POST',
    body: { credential: ` ${credential.toLowerCase()} `, username: '  林  ', password: 'a strong local passphrase' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.tokenType, 'Bearer');
  assert.equal(created.body.user.username, '林');
  assert.match(created.body.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(created.body.expiresAt, new Date(now + 2 * DAY).toISOString());
  const setupToken = created.body.token;
  assert.equal(runtime.setupRequired(), false);
  assert.equal(fs.existsSync(runtime.setupCredentialPath), false);

  const statusAfter = await request(runtime, '/setup/status', { token: setupToken });
  assert.equal(statusAfter.body.setupRequired, false);
  assert.equal(statusAfter.body.authenticated, true);
  assert.equal(statusAfter.body.user.username, '林');
  assert.equal(statusAfter.body.setupCredentialFile, undefined);

  const revealAfter = await request(runtime, '/local/setup-credential/reveal', {
    method: 'POST',
    ...revealHeaders(runtime),
  });
  assert.equal(revealAfter.status, 409);
  assert.equal(revealAfter.body.error.code, 'SETUP_ALREADY_COMPLETED');

  const secondSetup = await request(runtime, '/setup', {
    method: 'POST',
    body: { credential, username: '另一个账号', password: 'another strong passphrase' },
  });
  assert.equal(secondSetup.status, 409);
  assert.equal(secondSetup.body.error.code, 'SETUP_ALREADY_COMPLETED');

  const me = await request(runtime, '/api/v1/auth/me', { token: setupToken });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.username, '林');
  assert.equal((await request(runtime, '/api/v1/auth/me', { token: `${setupToken}x` })).status, 401);
  const unknownWithToken = await request(runtime, '/api/v1/not-a-route', { token: setupToken });
  assert.equal(unknownWithToken.status, 404);
  assert.equal(unknownWithToken.body.error.code, 'NOT_FOUND');

  // Inspect the real SQLite file, without going through the service layer.
  const db = openReadOnly(runtime);
  const userRow = db.prepare('SELECT * FROM users').get();
  assert.equal(userRow.username, '林');
  assert.notEqual(userRow.password_hash, 'a strong local passphrase');
  assert.match(userRow.password_hash, /^\$2[aby]\$04\$/);
  const sessionRowsBefore = db.prepare('SELECT * FROM sessions').all();
  assert.equal(sessionRowsBefore.length, 1);
  assert.notEqual(sessionRowsBefore[0].token_hash, setupToken);
  assert.match(sessionRowsBefore[0].token_hash, /^[0-9a-f]{64}$/);
  assert.equal(sessionRowsBefore[0].revoked_at, null);
  assert.equal(sessionRowsBefore[0].expires_at, created.body.expiresAt);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM schema_version WHERE version = 1').get().count, 1);
  db.close();

  const logout = await request(runtime, '/api/v1/auth/logout', { method: 'POST', token: setupToken });
  assert.equal(logout.status, 204);
  assert.equal(logout.text, '');
  const afterLogout = await request(runtime, '/api/v1/auth/me', { token: setupToken });
  assert.equal(afterLogout.status, 401);
  const db2 = openReadOnly(runtime);
  const revokedRow = db2.prepare('SELECT revoked_at FROM sessions ORDER BY created_at LIMIT 1').get();
  assert.equal(revokedRow.revoked_at, new Date(now).toISOString());
  const originalRevocation = revokedRow.revoked_at;
  db2.close();

  now += 1500;
  const logoutAgain = await request(runtime, '/api/v1/auth/logout', { method: 'POST', token: setupToken });
  assert.equal(logoutAgain.status, 401);
  const db3 = openReadOnly(runtime);
  assert.equal(db3.prepare('SELECT revoked_at FROM sessions ORDER BY created_at LIMIT 1').get().revoked_at, originalRevocation);
  db3.close();

  // Rate limit wrong passwords; expiry opens a fresh window, then correct login succeeds.
  for (let i = 0; i < 5; i += 1) {
    const bad = await request(runtime, '/api/v1/auth/login', {
      method: 'POST',
      body: { username: '林', password: 'definitely wrong password' },
    });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.code, 'INVALID_CREDENTIALS');
  }
  const limited = await request(runtime, '/api/v1/auth/login', {
    method: 'POST',
    body: { username: '林', password: 'a strong local passphrase' },
  });
  assert.equal(limited.status, 429);
  assert.equal(limited.body.error.code, 'TOO_MANY_ATTEMPTS');
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);
  now += 60_001;
  const login = await request(runtime, '/api/v1/auth/login', {
    method: 'POST',
    body: { username: 'LIN'.replace('LIN', '林'), password: 'a strong local passphrase' },
  });
  assert.equal(login.status, 200);
  assert.notEqual(login.body.token, setupToken);
  assert.equal(login.body.user.username, '林');
  const loginToken = login.body.token;
  assert.equal((await request(runtime, '/api/v1/auth/me', { token: loginToken })).status, 200);
  assert.equal((await request(runtime, '/api/v1/auth/me', { token: setupToken })).status, 401);

  now += 2 * DAY + 1;
  const expired = await request(runtime, '/api/v1/auth/me', { token: loginToken });
  assert.equal(expired.status, 401);
  assert.equal(expired.body.error.code, 'UNAUTHENTICATED');
  const statusExpired = await request(runtime, '/setup/status', { token: loginToken });
  assert.equal(statusExpired.body.authenticated, false);
  assert.equal(statusExpired.body.setupRequired, false);
});

test('node 1: restart keeps account, token and pending setup credential; malformed input is contained', async (t) => {
  const dataDir = tempDataDir(t);
  let now = Date.parse('2026-12-18T03:00:00.000Z');
  const clock = () => now;
  const first = await startCadenceHost({ dataDir, port: 0, bcryptCost: 4, now: clock });
  const credential = await reveal(first);
  await first.close();
  await first.close();
  assert.equal(first.app.server.listening, false);
  const second = await start(t, dataDir, { now: clock });
  const reread = await reveal(second);
  assert.equal(reread, credential, 'an unconsumed local credential should survive a restart');
  const created = await request(second, '/setup', {
    method: 'POST',
    body: { credential: reread, username: 'Persistent User', password: 'a passphrase that persists' },
  });
  assert.equal(created.status, 201);
  const token = created.body.token;
  await second.close();

  now += 5_000;
  const third = await start(t, dataDir, { now: clock });
  assert.equal(third.setupRequired(), false);
  const status = await request(third, '/setup/status', { token });
  assert.equal(status.body.authenticated, true);
  assert.equal(status.body.user.username, 'Persistent User');
  assert.equal((await request(third, '/api/v1/auth/me', { token })).status, 200);
  assert.equal(fs.existsSync(third.setupCredentialPath), false);

  // Login is case-insensitive for ASCII names; password stays exact.
  const login = await request(third, '/api/v1/auth/login', {
    method: 'POST',
    body: { username: 'persistent user', password: 'a passphrase that persists' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.username, 'Persistent User');
  const wrongCasePassword = await request(third, '/api/v1/auth/login', {
    method: 'POST',
    body: { username: 'persistent user', password: 'A PASSPHRASE THAT PERSISTS' },
  });
  assert.equal(wrongCasePassword.status, 401);

  // A malformed JSON document never reaches auth or changes data.
  const malformed = await request(third, '/api/v1/auth/login', {
    method: 'POST',
    body: '{"username":',
  });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.body.error.code, 'INVALID_JSON');
  const nullBody = await request(third, '/api/v1/auth/login', {
    method: 'POST',
    body: 'null',
  });
  assert.equal(nullBody.status, 400);
  assert.equal(nullBody.body.error.code, 'INVALID_REQUEST');
  const wrongContentType = await request(third, '/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: '{"username":"Persistent User","password":"a passphrase that persists"}',
  });
  assert.equal(wrongContentType.status, 400);
  assert.equal(wrongContentType.body.error.code, 'INVALID_REQUEST');

  // Oversize JSON returns the same non-leaking error envelope.
  const huge = await request(third, '/api/v1/auth/login', {
    method: 'POST',
    body: { username: 'x'.repeat(70 * 1024), password: 'something' },
  });
  assert.equal(huge.status, 413);
  assert.equal(huge.body.error.code, 'PAYLOAD_TOO_LARGE');
});

test('node 1: a second Cadence host cannot silently share the same port', async (t) => {
  const dataDir = tempDataDir(t);
  const runtime = await start(t, dataDir);
  await assert.rejects(
    startCadenceHost({ dataDir, port: runtime.port, bcryptCost: 4, logger: false }),
    (error) => error.code === 'EADDRINUSE',
  );
  // The failed attempt must not break the running server.
  assert.equal((await request(runtime, '/health')).status, 200);
});
