import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { AppError } from './errors.js';
import { FailureLimiter } from './rate-limit.js';
import { SetupCredentialStore } from './setup-credential.js';

const AUTHORIZATION = /^Bearer ([A-Za-z0-9_-]{32,256})$/;

function normalizeUsername(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateSetupInput(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'INVALID_REQUEST', '请求正文必须是一个 JSON 对象。');
  }
  const username = normalizeUsername(body.username);
  if (username.length < 1 || username.length > 64 || /[\u0000-\u001f\u007f]/.test(username)) {
    throw new AppError(400, 'INVALID_USERNAME', '用户名须为 1–64 个字符，且不能包含控制字符。');
  }
  if (typeof body.password !== 'string' || body.password.length < 8) {
    throw new AppError(400, 'INVALID_PASSWORD', '密码至少需要 8 个字符。');
  }
  if (Buffer.byteLength(body.password, 'utf8') > 72) {
    throw new AppError(400, 'INVALID_PASSWORD', '密码的 UTF-8 编码不能超过 72 字节。');
  }
  return { username, password: body.password };
}

function validateLoginInput(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'INVALID_REQUEST', '请求正文必须是一个 JSON 对象。');
  }
  if (typeof body.username !== 'string' || typeof body.password !== 'string'
      || body.username.length > 256 || body.password.length > 512) {
    throw new AppError(400, 'INVALID_REQUEST', '请输入用户名和密码。');
  }
  return { username: normalizeUsername(body.username), password: body.password };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export class AuthService {
  constructor({ db, dataDir, now = () => Date.now(), sessionTtlMs = 7 * 24 * 60 * 60 * 1000,
    bcryptCost = 12, loginMaxFailures = 5, loginWindowMs = 60_000,
    setupMaxFailures = 5, setupWindowMs = 60_000, setupCredential }) {
    this.db = db;
    this.now = now;
    this.sessionTtlMs = sessionTtlMs;
    this.bcryptCost = bcryptCost;
    this.setupCredential = setupCredential ?? new SetupCredentialStore(dataDir, { now });
    this.loginLimiter = new FailureLimiter({ max: loginMaxFailures, windowMs: loginWindowMs, now });
    this.setupLimiter = new FailureLimiter({ max: setupMaxFailures, windowMs: setupWindowMs, now });
    this.dummyHash = bcrypt.hashSync('cadence-dummy-password-not-a-user', bcryptCost);

    // A credential has no value once the single account exists. Remove any
    // leftover so a restart never leaves a stale secret in the data folder.
    if (this.userCount() > 0) {
      try { this.setupCredential.consume(); } catch { /* non-fatal cleanup */ }
    } else {
      this.setupCredential.ensureExists();
    }
  }

  userCount() {
    return Number(this.db.prepare('SELECT COUNT(*) AS count FROM users').get().count);
  }

  isSetupRequired() {
    return this.userCount() === 0;
  }

  getUserById(id) {
    return this.db.prepare('SELECT id, username, created_at, updated_at FROM users WHERE id = ?').get(id) ?? null;
  }

  static publicUser(row) {
    return { id: row.id, username: row.username };
  }

  issueSession(userId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const nowMs = this.now();
    const createdAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + this.sessionTtlMs).toISOString();
    this.db.prepare(`
      INSERT INTO sessions(token_hash, user_id, created_at, expires_at, revoked_at)
      VALUES (?, ?, ?, ?, NULL)
    `).run(hashToken(token), userId, createdAt, expiresAt);
    return { token, expiresAt };
  }

  sessionResponse(user) {
    const { token, expiresAt } = this.issueSession(user.id);
    return {
      tokenType: 'Bearer',
      token,
      expiresAt,
      user: AuthService.publicUser(user),
    };
  }

  authenticateToken(token) {
    if (typeof token !== 'string' || token.length < 32) {
      throw new AppError(401, 'UNAUTHENTICATED', '请先登录。', { 'WWW-Authenticate': 'Bearer' });
    }
    const row = this.db.prepare(`
      SELECT s.expires_at, s.revoked_at, u.id, u.username, u.created_at, u.updated_at
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `).get(hashToken(token));
    if (!row || row.revoked_at !== null || Date.parse(row.expires_at) <= this.now()) {
      throw new AppError(401, 'UNAUTHENTICATED', '登录已失效，请重新登录。', { 'WWW-Authenticate': 'Bearer' });
    }
    return { ...AuthService.publicUser(row), expiresAt: row.expires_at };
  }

  tokenFromAuthorization(header) {
    if (typeof header !== 'string') return null;
    const match = AUTHORIZATION.exec(header);
    return match ? match[1] : null;
  }

  optionalAuth(header) {
    const token = this.tokenFromAuthorization(header);
    if (!token) return null;
    try {
      return this.authenticateToken(token);
    } catch {
      return null;
    }
  }

  getStatus(header) {
    const user = this.optionalAuth(header);
    return {
      setupRequired: this.isSetupRequired(),
      authenticated: Boolean(user),
      user: user ? { id: user.id, username: user.username } : null,
    };
  }

  revealCredential() {
    if (!this.isSetupRequired()) {
      throw new AppError(409, 'SETUP_ALREADY_COMPLETED', '首个账号已经创建，首次设置凭据已作废。');
    }
    const credential = this.setupCredential.ensureExists();
    return {
      credential,
      createdAt: this.setupCredential.createdAt,
      filePath: this.setupCredential.filePath,
    };
  }

  authorizeFirstRunRestore({ credential, ip }) {
    if (!this.isSetupRequired()) {
      throw new AppError(409, 'SETUP_ALREADY_COMPLETED', '这台电脑已有账号，请登录后在备份与恢复中操作。');
    }
    const ipKey = `setup:ip:${ip}`;
    const retry = this.setupLimiter.retryAfterSeconds(ipKey);
    if (retry > 0) {
      throw new AppError(429, 'TOO_MANY_ATTEMPTS', '尝试次数过多，请稍后再试。', { 'Retry-After': String(retry) });
    }
    this.setupCredential.ensureExists();
    if (!this.setupCredential.verify(credential)) {
      this.setupLimiter.recordFailure(ipKey);
      throw new AppError(401, 'INVALID_SETUP_CREDENTIAL', '首次设置凭据无效，请重新核对。');
    }
  }

  async setup({ body, ip }) {
    const { username, password } = validateSetupInput(body);
    if (this.userCount() > 0) {
      throw new AppError(409, 'SETUP_ALREADY_COMPLETED', '首个账号已经创建，请直接登录。');
    }
    const ipKey = `setup:ip:${ip}`;
    const retry = this.setupLimiter.retryAfterSeconds(ipKey);
    if (retry > 0) {
      throw new AppError(429, 'TOO_MANY_ATTEMPTS', '尝试次数过多，请稍后再试。', { 'Retry-After': String(retry) });
    }
    this.setupCredential.ensureExists();
    if (!this.setupCredential.verify(body.credential)) {
      this.setupLimiter.recordFailure(ipKey);
      throw new AppError(401, 'INVALID_SETUP_CREDENTIAL', '首次设置凭据无效，请重新核对。');
    }

    const passwordHash = await bcrypt.hash(password, this.bcryptCost);
    const nowMs = this.now();
    const nowIso = new Date(nowMs).toISOString();
    const user = { id: crypto.randomUUID(), username };
    let response;
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      if (this.userCount() > 0) {
        this.db.exec('ROLLBACK;');
        throw new AppError(409, 'SETUP_ALREADY_COMPLETED', '首个账号已经创建，请直接登录。');
      }
      this.db.prepare(`
        INSERT INTO users(id, username, password_hash, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(user.id, username, passwordHash, nowIso, nowIso);
      const created = this.getUserById(user.id);
      response = this.sessionResponse(created);
      this.db.exec('COMMIT;');
    } catch (error) {
      try { this.db.exec('ROLLBACK;'); } catch { /* transaction may already be closed */ }
      throw error;
    }
    this.setupLimiter.reset(ipKey);
    try { this.setupCredential.consume(); } catch { /* account exists; credential is unusable regardless */ }
    return response;
  }

  async login({ body, ip }) {
    const { username, password } = validateLoginInput(body);
    const ipKey = `login:ip:${ip}`;
    const userKey = `login:user:${ip}|${username.toLowerCase()}`;
    const retry = Math.max(
      this.loginLimiter.retryAfterSeconds(ipKey),
      this.loginLimiter.retryAfterSeconds(userKey),
    );
    if (retry > 0) {
      throw new AppError(429, 'TOO_MANY_ATTEMPTS', '尝试次数过多，请稍后再试。', { 'Retry-After': String(retry) });
    }
    const row = this.db.prepare(`
      SELECT id, username, password_hash, created_at, updated_at FROM users WHERE username = ?
    `).get(username);
    const ok = row
      ? await bcrypt.compare(password, row.password_hash)
      : await bcrypt.compare(password, this.dummyHash);
    if (!row || !ok) {
      this.loginLimiter.recordFailure(ipKey);
      this.loginLimiter.recordFailure(userKey);
      throw new AppError(401, 'INVALID_CREDENTIALS', '用户名或密码不正确。');
    }
    this.loginLimiter.reset(ipKey);
    this.loginLimiter.reset(userKey);
    return this.sessionResponse(row);
  }

  logout(token) {
    const revokedAt = new Date(this.now()).toISOString();
    this.authenticateToken(token);
    this.db.prepare(`
      UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL
    `).run(revokedAt, hashToken(token));
    return { revokedAt };
  }
}
