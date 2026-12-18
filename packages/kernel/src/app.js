import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import fastifyCors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { listCoreMigrationVersions, openCoreDatabase } from './database.js?runtime=0.3.6';
import { AuthService } from './auth.js?runtime=0.3.6';
import { AppError, errorBody } from './errors.js';
import { ModuleManager } from './modules.js?runtime=0.3.6';
import {
  DEFAULT_BACKUP_INTERVAL_MS,
  DEFAULT_BACKUP_RETENTION,
  DEFAULT_MAX_ARCHIVE_BYTES,
  DEFAULT_MAX_UNCOMPRESSED_BYTES,
  MaintenanceService,
} from './backup.js?runtime=0.3.6';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultWebRoot = path.resolve(packageDir, '../web-client/dist/web');
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost']);

function normalizeOrigin(value) {
  if (typeof value !== 'string' || value.length === 0) return null;
  try {
    const url = new URL(value);
    // DSH Desktop serves its trusted renderer from a packaged custom scheme.
    // WHATWG URL reports the origin of non-special schemes as "null", so keep
    // this one explicitly allow-listed origin in its serialized form.
    if (url.protocol === 'dsh-app:' && url.hostname === 'app' && !url.username && !url.password) {
      return 'dsh-app://app';
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Loopback aliases are equivalent; arbitrary remote origins are not. */
function originsWithLoopbackAliases(values) {
  const result = new Set();
  for (const value of values) {
    const normalized = normalizeOrigin(value);
    if (!normalized) continue;
    result.add(normalized);
    const url = new URL(normalized);
    if (LOOPBACK_HOSTS.has(url.hostname)) {
      const alias = new URL(normalized);
      alias.hostname = url.hostname === '127.0.0.1' ? 'localhost' : '127.0.0.1';
      result.add(alias.origin);
    }
  }
  return result;
}

export function resolveDataDir(value) {
  const configured = value ?? process.env.CADENCE_DATA_DIR ?? path.join(os.homedir(), 'dsh-reflect-data');
  if (configured === '~') return os.homedir();
  if (configured.startsWith('~/') || configured.startsWith('~\\')) {
    return path.resolve(os.homedir(), configured.slice(2));
  }
  return path.resolve(configured);
}

function resolvePort(value) {
  const raw = value ?? process.env.CADENCE_PORT ?? 4318;
  const port = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('Cadence port must be an integer from 0 through 65535.');
  }
  return port;
}

/**
 * Builds a kernel-only loopback API plus the standalone shell. This function
 * deliberately has no DSH imports, so a plain Fastify process can run it.
 */
export async function createCadenceApp(options = {}) {
  if (options.host && options.host !== '127.0.0.1') {
    throw new Error('Cadence only binds to 127.0.0.1 in P1.');
  }
  const dataDir = resolveDataDir(options.dataDir);
  const now = options.now ?? (() => Date.now());
  const logger =
    options.moduleLogger ??
    (options.logger && typeof options.logger === 'object' ? options.logger : console);

  // The stack is replaceable as one unit. Restore closes the old stack and
  // reopens this exact factory; routes always dereference the current auth and
  // modules through these bindings, never a stale handle from a prior stack.
  let database;
  let auth;
  let modules;
  let currentStack = null;

  async function openStack() {
    const nextDatabase = openCoreDatabase(dataDir, { now: () => new Date(now()) });
    let nextAuth = null;
    let nextModules = null;
    try {
      nextAuth = new AuthService({
        db: nextDatabase.db,
        dataDir,
        now,
        sessionTtlMs: options.sessionTtlMs,
        bcryptCost: options.bcryptCost ?? 12,
        loginMaxFailures: options.loginMaxFailures,
        loginWindowMs: options.loginWindowMs,
        setupMaxFailures: options.setupMaxFailures,
        setupWindowMs: options.setupWindowMs,
        setupCredential: options.setupCredential,
      });
      nextModules = new ModuleManager({
        db: nextDatabase.db,
        dataDir,
        now,
        logger,
        drainTimeoutMs: options.moduleDrainTimeoutMs ?? 5000,
        purgeConfirmationTtlMs: options.purgeConfirmationTtlMs ?? 5 * 60 * 1000,
        moduleConfig: options.moduleConfig instanceof Map ? options.moduleConfig : new Map(),
      });
      await nextModules.initialize();
      return { database: nextDatabase, auth: nextAuth, modules: nextModules };
    } catch (error) {
      try { await nextModules?.shutdown(); } catch { /* preserve the construction error */ }
      try { nextDatabase.close(); } catch { /* best effort during failed reopen */ }
      throw error;
    }
  }

  currentStack = await openStack();
  database = currentStack.database;
  auth = currentStack.auth;
  modules = currentStack.modules;

  const allowedOrigins = originsWithLoopbackAliases(options.allowedOrigins ?? []);
  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: options.bodyLimit ?? 64 * 1024,
    requestTimeout: options.requestTimeout ?? 15_000,
  });

  const runtime = {
    app,
    auth,
    modules,
    db: database.db,
    dataDir,
    coreDbPath: database.path,
    setupCredentialPath: auth.setupCredential.filePath,
    origin: null,
    port: null,
    isOriginAllowed(origin) {
      return typeof origin === 'string' && allowedOrigins.has(origin);
    },
    allowOrigin(origin) {
      for (const value of originsWithLoopbackAliases([origin])) allowedOrigins.add(value);
    },
    setupRequired() {
      return auth.isSetupRequired();
    },
    getSetupCredential() {
      return auth.isSetupRequired() ? auth.setupCredential.credential : null;
    },
  };

  async function closeDatabases() {
    const stack = currentStack;
    currentStack = null;
    if (!stack) return [];
    try {
      return await stack.modules.shutdown();
    } finally {
      stack.database.close();
    }
  }

  async function reopenDatabases() {
    const next = await openStack();
    currentStack = next;
    database = next.database;
    auth = next.auth;
    modules = next.modules;
    runtime.auth = auth;
    runtime.modules = modules;
    runtime.db = database.db;
    runtime.coreDbPath = database.path;
    runtime.setupCredentialPath = auth.setupCredential.filePath;
  }

  const maintenance = new MaintenanceService({
    dataDir,
    now,
    retentionCount: options.backupRetention ?? DEFAULT_BACKUP_RETENTION,
    intervalMs: options.backupIntervalMs ?? DEFAULT_BACKUP_INTERVAL_MS,
    maxArchiveBytes: options.maxBackupArchiveBytes ?? DEFAULT_MAX_ARCHIVE_BYTES,
    maxUncompressedBytes: options.maxBackupUncompressedBytes ?? DEFAULT_MAX_UNCOMPRESSED_BYTES,
    supportedCoreVersions: listCoreMigrationVersions(),
    drainTimeoutMs: options.maintenanceDrainTimeoutMs ?? 15_000,
    logger,
    hooks: options.maintenanceHooks,
    closeDatabases,
    reopenDatabases,
  });
  runtime.maintenance = maintenance;

  let closingResources = null;
  runtime.closeResources = () => {
    if (!closingResources) {
      closingResources = (async () => {
        maintenance.stop();
        await closeDatabases();
      })();
    }
    return closingResources;
  };

  app.decorate('cadence', runtime);

  app.addContentTypeParser(
    'application/zip',
    { parseAs: 'buffer', bodyLimit: maintenance.maxArchiveBytes },
    (_request, body, done) => done(null, body),
  );

  await app.register(fastifyCors, {
    origin(origin, callback) {
      callback(null, runtime.isOriginAllowed(origin));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'X-Cadence-Setup-Reveal',
      'X-Cadence-Setup-Restore',
      'X-Cadence-Setup-Credential',
    ],
    maxAge: 600,
  });

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'DENY');
    if (request.url.startsWith('/api/') || request.url.startsWith('/setup') || request.url.startsWith('/local/')) {
      reply.header('Cache-Control', 'no-store');
    }
    return payload;
  });

  // Maintenance gate. Backup/restore themselves are not counted; every other
  // DB-backed request is counted until its response completes. Setting
  // `active` synchronously in MaintenanceService stops new entrants before we
  // wait for this counter to reach zero.
  app.addHook('onRequest', async (request, reply) => {
    const pathname = (request.raw.url ?? '').split('?')[0];
    const isMaintenanceRoute =
      request.method === 'POST' &&
      (pathname === '/api/v1/backups' ||
        pathname === '/api/v1/restore' ||
        pathname === '/local/restore');
    if (isMaintenanceRoute) return;
    const isGuarded =
      pathname.startsWith('/api/') ||
      pathname.startsWith('/setup') ||
      pathname.startsWith('/local/');
    if (!isGuarded) return;
    if (maintenance.active) {
      reply.header('Retry-After', '1');
      throw new AppError(503, 'MAINTENANCE_IN_PROGRESS', 'Cadence 正在备份或恢复数据，请稍后重试。', {
        'Retry-After': '1',
      });
    }
    request.cadenceOrdinary = true;
    maintenance.enterRequest();
  });

  app.addHook('onResponse', async (request) => {
    if (request.cadenceOrdinary) maintenance.leaveRequest();
  });

  /**
   * Default-deny gate for the versioned API. Only the documented login route
   * is public under /api/v1. Pre-auth first-run endpoints deliberately live at
   * /setup and /local, outside that namespace.
   */
  app.addHook('onRequest', async (request) => {
    const pathname = (request.raw.url ?? '').split('?')[0];
    if (!pathname.startsWith('/api/v1/')) return;
    if (pathname === '/api/v1/auth/login' && request.method === 'POST') return;
    const token = auth.tokenFromAuthorization(request.headers.authorization);
    if (!token) {
      throw new AppError(401, 'UNAUTHENTICATED', '请先登录。', { 'WWW-Authenticate': 'Bearer' });
    }
    request.cadence = { token, user: auth.authenticateToken(token) };
  });

  // Install error handlers before registering routes: Fastify captures the
  // handler on each route at registration time.
  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send(errorBody('NOT_FOUND', '未找到该接口或资源。'));
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      reply.code(error.status).headers(error.headers).send(errorBody(error.code, error.message));
      return;
    }
    if (error.code === 'FST_ERR_CTP_INVALID_JSON_BODY') {
      reply.code(400).send(errorBody('INVALID_JSON', '请求正文不是合法的 JSON。'));
      return;
    }
    if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE' || error.statusCode === 413) {
      reply.code(413).send(errorBody('PAYLOAD_TOO_LARGE', '请求正文过大。'));
      return;
    }
    if (error.statusCode === 415) {
      reply.code(415).send(errorBody('UNSUPPORTED_MEDIA_TYPE', '请使用 application/json；恢复备份时请直接上传 application/zip。'));
      return;
    }
    if (error.statusCode === 400) {
      reply.code(400).send(errorBody('INVALID_REQUEST', '请求格式不正确。'));
      return;
    }
    if (request.log && typeof request.log.error === 'function') request.log.error(error);
    else if (options.logger) console.error(error);
    reply.code(500).send(errorBody('INTERNAL_ERROR', '服务暂时无法处理该请求。'));
  });

  app.get('/health', async () => ({ status: 'ok', service: 'cadence', apiVersion: 'v1' }));

  // Pre-auth, local-only bootstrap endpoints. They are intentionally outside /api/v1.
  app.get('/setup/status', async (request) => {
    const status = auth.getStatus(request.headers.authorization);
    return status.setupRequired ? { ...status, setupCredentialFile: runtime.setupCredentialPath } : status;
  });

  app.post('/local/setup-credential/reveal', async (request) => {
    if (!runtime.isOriginAllowed(request.headers.origin)) {
      throw new AppError(403, 'UNTRUSTED_ORIGIN', '只能在已允许的 Cadence 界面中查看首次设置凭据。');
    }
    if (request.headers['x-cadence-setup-reveal'] !== '1') {
      throw new AppError(403, 'REVEAL_NOT_CONFIRMED', '需要明确确认后才能查看首次设置凭据。');
    }
    return auth.revealCredential();
  });

  let firstRunRestorePending = false;
  app.post('/local/restore', { bodyLimit: maintenance.maxArchiveBytes }, async (request, reply) => {
    if (!auth.isSetupRequired()) {
      throw new AppError(409, 'SETUP_ALREADY_COMPLETED', '这台电脑已有账号，请登录后在备份与恢复中操作。');
    }
    if (!runtime.isOriginAllowed(request.headers.origin)) {
      throw new AppError(403, 'UNTRUSTED_ORIGIN', '只能在已允许的 Cadence 界面中从备份恢复。');
    }
    if (request.headers['x-cadence-setup-restore'] !== '1') {
      throw new AppError(403, 'RESTORE_NOT_CONFIRMED', '需要明确确认后才能从备份恢复。');
    }
    if (firstRunRestorePending) {
      throw new AppError(409, 'RESTORE_IN_PROGRESS', '已有恢复操作正在进行，请稍候。');
    }
    auth.authorizeFirstRunRestore({
      credential: request.headers['x-cadence-setup-credential'],
      ip: request.ip,
    });
    if (!Buffer.isBuffer(request.body)) {
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', '恢复备份时请上传 application/zip 原始数据。');
    }
    // The credential is checked synchronously above; block a second entrant
    // before the first one consumes it and reopens the database stack.
    firstRunRestorePending = true;
    try {
      return reply.code(200).send(await maintenance.restoreArchive(request.body));
    } finally {
      firstRunRestorePending = false;
    }
  });

  app.post('/setup', async (request, reply) => {
    const result = await auth.setup({ body: request.body, ip: request.ip });
    return reply.code(201).send(result);
  });

  app.post('/api/v1/auth/login', async (request) => auth.login({ body: request.body, ip: request.ip }));

  app.post('/api/v1/auth/logout', async (request, reply) => {
    auth.logout(request.cadence.token);
    return reply.code(204).send();
  });

  app.get('/api/v1/auth/me', async (request) => ({
    user: { id: request.cadence.user.id, username: request.cadence.user.username },
  }));

  // Node ②: module manager and its extension registries. Every endpoint here
  // is under /api/v1 and therefore covered by the default-deny auth hook.
  app.get('/api/v1/modules', async () => modules.list());
  app.get('/api/v1/modules/:id', async (request) => ({ module: modules.get(request.params.id) }));
  app.get('/api/v1/slots', async () => modules.listSlots());
  app.post('/api/v1/modules/discover', async () => modules.discover());
  app.post('/api/v1/modules/:id/enable', async (request) => modules.enable(request.params.id));
  app.post('/api/v1/modules/:id/disable', async (request) => modules.disable(request.params.id));
  app.post('/api/v1/modules/:id/uninstall', async (request) => modules.uninstall(request.params.id));
  app.post('/api/v1/modules/:id/purge/prepare', async (request) => modules.preparePurge(request.params.id));
  app.post('/api/v1/modules/:id/purge', async (request) => modules.purge(request.params.id, request.body));

  // Node ③: backups, recovery and maintenance lifecycle.
  app.post('/api/v1/backups', async (request, reply) => {
    const backup = await maintenance.createBackup({ kind: 'manual' });
    return reply.code(201).send({ backup });
  });
  app.get('/api/v1/backups', async () => maintenance.listBackups());
  app.get('/api/v1/backups/:filename/download', async (request, reply) => {
    const file = maintenance.readBackup(request.params.filename);
    return reply
      .header('Content-Type', 'application/zip')
      .header('Content-Disposition', `attachment; filename="${file.filename}"`)
      .header('Content-Length', String(file.bytes.byteLength))
      .send(file.bytes);
  });
  app.post('/api/v1/restore', { bodyLimit: maintenance.maxArchiveBytes }, async (request, reply) => {
    if (!Buffer.isBuffer(request.body)) {
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', '恢复备份时请上传 application/zip 原始数据。');
    }
    return reply.code(200).send(await maintenance.restoreArchive(request.body));
  });

  // One authenticated gateway route for all module APIs. Modules only own
  // handlers beneath their own /api/v1/m/<id> prefix and never attach Fastify
  // routes directly; disabling removes their reachability without disturbing
  // any other module.
  app.all('/api/v1/m/*', async (request, reply) => modules.dispatch(request, reply));

  // Standalone UI. DSH uses the same React components through its own client
  // bundle; it never loads this HTML route.
  const webRoot = options.webRoot ?? defaultWebRoot;
  const indexPath = path.join(webRoot, 'index.html');
  const assetsDir = path.join(webRoot, 'assets');
  if (fs.existsSync(indexPath)) {
    const indexHtml = fs.readFileSync(indexPath, 'utf8');
    await app.register(fastifyStatic, {
      root: assetsDir,
      prefix: '/assets/',
      cacheControl: true,
      maxAge: '1h',
      index: false,
    });
    app.get('/', async (request, reply) => {
      reply
        .header('Content-Type', 'text/html; charset=utf-8')
        .header('Cache-Control', 'no-store')
        .header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'");
      return reply.send(indexHtml);
    });
  } else {
    app.get('/', async (request, reply) => reply.code(503).type('text/plain; charset=utf-8')
      .send('Cadence 界面尚未构建。请先运行 pnpm build，然后重启 Cadence 本机服务。'));
  }

  app.addHook('onClose', async () => {
    await runtime.closeResources();
  });

  maintenance.startSchedule();
  return runtime;
}

export async function startCadenceHost(options = {}) {
  const port = resolvePort(options.port);
  const runtime = await createCadenceApp(options);
  try {
    await runtime.app.listen({ host: '127.0.0.1', port });
    const address = runtime.app.server.address();
    runtime.port = address.port;
    runtime.origin = `http://127.0.0.1:${runtime.port}`;
    runtime.allowOrigin(runtime.origin);
    runtime.allowOrigin(`http://localhost:${runtime.port}`);
  } catch (error) {
    await runtime.app.close().catch(() => {});
    runtime.closeResources();
    throw error;
  }
  let closing;
  runtime.close = () => {
    if (!closing) closing = runtime.app.close().finally(() => runtime.closeResources());
    return closing;
  };
  return runtime;
}
