import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';
import { AppError } from './errors.js';
import {
  KERNEL_CORE_VERSION,
  MODULE_ID_PATTERN,
  formatProblems,
  validateManifest,
} from './manifest.js';
import { SlotRegistry } from './slots.js';

const MAX_ENABLED = 4;
const ROUTE_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const ROUTE_PARAM = /^:[A-Za-z_][A-Za-z0-9_]*$/;
let importGeneration = 0;
// Every manager instance gets its own module-import namespace. The generation
// counter alone would restart at 1 after a host reload and could resolve an
// older module entry from Node's ESM cache.
const importInstance = crypto.randomUUID();

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

function safeManifest(raw) {
  if (!isPlainObject(raw)) return {};
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    // The value still came from local JSON; this only protects the API shape.
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      value === null ||
      (Array.isArray(value) && value.every((item) => typeof item === 'string')) ||
      (isPlainObject(value) && Object.values(value).every((item) => typeof item === 'string'))
    ) {
      out[key] = value;
    }
  }
  return out;
}

function normalizeRoutePath(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) {
    throw new AppError(400, 'ROUTE_INVALID', '模块路由路径必须以 / 开头。');
  }
  if (
    value.includes('?') ||
    value.includes('#') ||
    value.includes('\\') ||
    value.includes('*') ||
    value.includes('//') ||
    /[\u0000-\u0020\u007f]/.test(value)
  ) {
    throw new AppError(400, 'ROUTE_INVALID', `模块路由路径非法：${value}`);
  }
  let normalized = value.length > 1 && value.endsWith('/') ? value.slice(0, -1) : value;
  if (normalized.length > 240) {
    throw new AppError(400, 'ROUTE_INVALID', '模块路由路径过长。');
  }
  const segments = normalized.split('/').slice(1);
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..') {
      throw new AppError(400, 'ROUTE_INVALID', `模块路由路径含非法段：${value}`);
    }
    if (segment.startsWith(':') && !ROUTE_PARAM.test(segment)) {
      throw new AppError(400, 'ROUTE_INVALID', `模块路由参数非法：${segment}`);
    }
  }
  if (normalized === '') normalized = '/';
  return normalized;
}

function compileRoute(route) {
  const segments = route.path.split('/').slice(1);
  route.segments = segments;
  route.paramNames =
    route.path === '/' ? [] : segments.filter((part) => part.startsWith(':')).map((part) => part.slice(1));
}

function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    throw new AppError(400, 'PATH_INVALID', '请求路径编码非法。');
  }
}

function makeLogger(id, sink) {
  const prefix = `[cadence:${id}]`;
  const write = (level, args) => {
    if (!sink) return;
    const fn =
      typeof sink[level] === 'function'
        ? sink[level]
        : typeof sink.log === 'function'
          ? sink.log
          : null;
    if (fn) fn.call(sink, prefix, ...args);
  };
  return {
    debug: (...args) => write('debug', args),
    info: (...args) => write('info', args),
    warn: (...args) => write('warn', args),
    error: (...args) => write('error', args),
  };
}

export class ModuleManager {
  constructor({
    db,
    dataDir,
    now = () => Date.now(),
    coreVersion = KERNEL_CORE_VERSION,
    maxEnabled = MAX_ENABLED,
    drainTimeoutMs = 5000,
    purgeConfirmationTtlMs = 5 * 60 * 1000,
    logger = null,
    moduleConfig = new Map(),
  }) {
    this.db = db;
    this.dataDir = path.resolve(dataDir);
    this.modulesRoot = path.join(this.dataDir, 'modules');
    this.now = now;
    this.coreVersion = coreVersion;
    this.maxEnabled = maxEnabled;
    this.drainTimeoutMs = drainTimeoutMs;
    this.purgeConfirmationTtlMs = purgeConfirmationTtlMs;
    this.logger = logger;
    this.moduleConfig = moduleConfig;
    this.runtimes = new Map();
    this.serviceProviders = new Map();
    this.slots = new SlotRegistry();
    this.purgeTickets = new Map();
    this.queue = Promise.resolve();
  }

  _exclusive(task) {
    const run = this.queue.then(task, task);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  _nowIso() {
    return new Date(this.now()).toISOString();
  }

  _row(id) {
    return this.db.prepare('SELECT * FROM modules WHERE id = ?').get(id) ?? null;
  }

  _summary(row) {
    if (!row) return null;
    let manifest = {};
    try {
      manifest = JSON.parse(row.manifest_json);
    } catch {
      // A corrupted stored JSON must stay inspectable rather than break list.
    }
    const runtime = this.runtimes.get(row.id);
    return {
      id: row.id,
      name: row.name,
      version: row.version,
      core: row.core,
      apiPrefix: row.api_prefix,
      dataFile: row.data_file,
      state: row.state,
      error: row.error,
      active: row.state === 'enabled' && runtime?.phase === 'active',
      runtimePhase: runtime?.phase ?? null,
      uiSlots: Array.isArray(manifest.uiSlots) ? manifest.uiSlots : [],
      permissions: Array.isArray(manifest.permissions) ? manifest.permissions : [],
      provides: Array.isArray(manifest.provides) ? manifest.provides : [],
      consumes: Array.isArray(manifest.consumes) ? manifest.consumes : [],
      migrations: Array.isArray(manifest.migrations) ? manifest.migrations : [],
      discoveredAt: row.discovered_at,
      updatedAt: row.updated_at,
    };
  }

  _catalog() {
    const rows = this.db.prepare('SELECT * FROM modules ORDER BY id').all();
    return {
      modules: rows.map((row) => this._summary(row)),
      enabledCount: rows.filter((row) => row.state === 'enabled').length,
      maxEnabled: this.maxEnabled,
    };
  }

  _insertRow({ id, manifest, state, error, timestamp }) {
    const m = safeManifest(manifest);
    const text = (field) => (typeof m[field] === 'string' ? m[field] : '');
    this.db
      .prepare(
        `INSERT INTO modules
          (id, name, version, core, api_prefix, data_file, manifest_json, state, error, discovered_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        text('name') || id,
        text('version'),
        text('core'),
        text('apiPrefix'),
        text('dataFile'),
        JSON.stringify(m),
        state,
        error,
        timestamp,
        timestamp,
      );
  }

  _storeManifest(row, manifest, state, error, timestamp) {
    this.db
      .prepare(
        `UPDATE modules
            SET name = ?, version = ?, core = ?, api_prefix = ?, data_file = ?,
                manifest_json = ?, state = ?, error = ?, updated_at = ?
          WHERE id = ?`,
      )
      .run(
        manifest.name ?? row.name,
        manifest.version ?? row.version,
        manifest.core ?? row.core,
        manifest.apiPrefix ?? row.api_prefix,
        manifest.dataFile ?? row.data_file,
        JSON.stringify(safeManifest(manifest)),
        state,
        error,
        timestamp,
        row.id,
      );
  }

  _persistInvalid(id, manifest, errorText, timestamp = this._nowIso()) {
    const row = this._row(id);
    if (row) {
      this._storeManifest(row, safeManifest(manifest), 'invalid', errorText, timestamp);
    } else {
      this._insertRow({
        id,
        manifest: safeManifest(manifest),
        state: 'invalid',
        error: errorText,
        timestamp,
      });
    }
  }

  _setState(id, state, error) {
    this.db
      .prepare('UPDATE modules SET state = ?, error = ?, updated_at = ? WHERE id = ?')
      .run(state, error, this._nowIso(), id);
  }

  /**
   * Local directory discovery. Existing live runtimes are not disturbed by a
   * re-scan; removed enabled registrations are only refused at startup or when
   * no runtime backs the enabled row.
   */
  _scan({ initial }) {
    fs.mkdirSync(this.modulesRoot, { recursive: true, mode: 0o700 });
    const timestamp = this._nowIso();
    const activeIds = new Set();
    for (const [id, runtime] of this.runtimes) {
      if (runtime.phase === 'active') activeIds.add(id);
    }
    const entries = fs
      .readdirSync(this.modulesRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    const seen = new Set();
    const toStart = [];

    for (const folder of entries) {
      if (!initial && activeIds.has(folder)) {
        // A live module keeps serving its validated snapshot until disabled.
        seen.add(folder);
        continue;
      }
      seen.add(folder);
      const existing = this._row(folder);
      const manifestPath = path.join(this.modulesRoot, folder, 'manifest.json');
      let raw;
      let manifest;
      try {
        raw = fs.readFileSync(manifestPath, 'utf8');
        manifest = JSON.parse(raw);
      } catch (error) {
        const text = `MANIFEST_INVALID: 无法读取或解析 ${folder}/manifest.json：${messageOf(error)}`;
        this._persistInvalid(folder, null, text, timestamp);
        continue;
      }
      if (!MODULE_ID_PATTERN.test(folder)) {
        this._persistInvalid(
          folder,
          manifest,
          'MODULE_ID_MISMATCH: 模块目录名必须是小写字母开头的 1–32 位小写字母、数字或连字符。',
          timestamp,
        );
        continue;
      }
      const validation = validateManifest(manifest, {
        modulesRoot: this.modulesRoot,
        moduleId: folder,
        coreVersion: this.coreVersion,
      });
      if (!validation.ok) {
        this._persistInvalid(folder, manifest, formatProblems(validation.errors), timestamp);
        continue;
      }

      const sameIdentity =
        existing &&
        existing.id === manifest.id &&
        existing.api_prefix === manifest.apiPrefix &&
        existing.data_file === manifest.dataFile;
      const identityIsLocked =
        existing &&
        (existing.state !== 'invalid' ||
          (existing.error || '').startsWith('MODULE_MANIFEST_MISMATCH'));
      if (identityIsLocked && !sameIdentity) {
        // Never overwrite the stored identity with a changed manifest: an
        // enabled module found changed at startup, or a disabled/discovered
        // module changed before its next enable, must remain invalid.
        this._setState(
          folder,
          'invalid',
          'MODULE_MANIFEST_MISMATCH: 启用前核对失败：manifest 的 id、apiPrefix、dataFile 与 modules 表记录不一致。',
        );
        continue;
      }
      if (existing?.state === 'enabled') {
        this._storeManifest(existing, manifest, 'enabled', null, timestamp);
        toStart.push(folder);
        continue;
      }
      if (existing) {
        // An invalid row that now validates again (for example a missing
        // migration file was restored) can be rediscovered. Identity-locked
        // mismatches were already refused above and stay invalid.
        const nextState = existing.state === 'disabled' ? 'disabled' : 'discovered';
        this._storeManifest(existing, manifest, nextState, null, timestamp);
      } else {
        this._insertRow({
          id: folder,
          manifest,
          state: 'discovered',
          error: null,
          timestamp,
        });
      }
    }

    for (const row of this.db.prepare('SELECT * FROM modules').all()) {
      if (seen.has(row.id)) continue;
      if (!initial && activeIds.has(row.id)) continue;
      if (row.state !== 'invalid' || row.error !== 'MANIFEST_MISSING: 模块目录或 manifest.json 已不存在。') {
        this._setState(row.id, 'invalid', 'MANIFEST_MISSING: 模块目录或 manifest.json 已不存在。');
      }
    }
    return toStart;
  }

  async initialize() {
    return this._exclusive(async () => {
      const toStart = this._scan({ initial: true });
      for (const id of toStart) {
        try {
          await this._startRuntime(id);
        } catch (error) {
          const text = error instanceof AppError ? `${error.code}: ${error.message}` : `MODULE_ENABLE_FAILED: ${messageOf(error)}`;
          this._persistInvalid(id, this._row(id) ? JSON.parse(this._row(id).manifest_json) : {}, text);
        }
      }
      return this._catalog();
    });
  }

  async discover() {
    return this._exclusive(() => {
      this._scan({ initial: false });
      return this._catalog();
    });
  }

  list() {
    return this._catalog();
  }

  get(id) {
    const row = typeof id === 'string' ? this._row(id) : null;
    if (!row) throw new AppError(404, 'MODULE_NOT_FOUND', '模块不存在。');
    return this._summary(row);
  }

  listSlots() {
    return { slots: this.slots.list() };
  }

  _readValidManifest(row) {
    const manifestPath = path.join(this.modulesRoot, row.id, 'manifest.json');
    let manifest;
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (error) {
      throw new AppError(
        422,
        'MANIFEST_INVALID',
        `无法读取或解析 ${row.id}/manifest.json：${messageOf(error)}`,
      );
    }
    const validation = validateManifest(manifest, {
      modulesRoot: this.modulesRoot,
      moduleId: row.id,
      coreVersion: this.coreVersion,
    });
    if (!validation.ok) {
      const first = validation.errors[0];
      throw new AppError(422, first.code, formatProblems(validation.errors));
    }
    if (
      manifest.id !== row.id ||
      manifest.apiPrefix !== row.api_prefix ||
      manifest.dataFile !== row.data_file
    ) {
      throw new AppError(
        409,
        'MODULE_MANIFEST_MISMATCH',
        '启用前核对失败：manifest 的 id、apiPrefix、dataFile 与 modules 表记录不一致。',
      );
    }
    return manifest;
  }

  _recordFailure(id, error) {
    const text =
      error instanceof AppError
        ? `${error.code}: ${error.message}`
        : `MODULE_ENABLE_FAILED: ${messageOf(error)}`;
    const row = this._row(id);
    let manifest = {};
    if (row) {
      try {
        manifest = JSON.parse(row.manifest_json);
      } catch {
        manifest = {};
      }
    }
    this._persistInvalid(id, manifest, text);
  }

  async enable(id) {
    return this._exclusive(async () => {
      const row = typeof id === 'string' ? this._row(id) : null;
      if (!row) throw new AppError(404, 'MODULE_NOT_FOUND', '模块不存在。');
      if (row.state === 'invalid') {
        throw new AppError(409, 'MODULE_INVALID', row.error || '模块未通过校验，不能启用。');
      }
      if (row.state === 'enabled') {
        throw new AppError(409, 'MODULE_ALREADY_ENABLED', '模块已经启用。');
      }
      if (row.state !== 'discovered' && row.state !== 'disabled') {
        throw new AppError(409, 'MODULE_STATE_INVALID', `当前状态 ${row.state} 不能启用。`);
      }
      const enabledCount = this.db
        .prepare("SELECT COUNT(*) AS count FROM modules WHERE state = 'enabled'")
        .get().count;
      if (enabledCount >= this.maxEnabled) {
        throw new AppError(
          409,
          'MODULE_LIMIT_REACHED',
          `最多同时启用 ${this.maxEnabled} 个模块，请先停用一个已启用模块。`,
        );
      }

      let manifest;
      let runtime;
      try {
        manifest = this._readValidManifest(row);
        runtime = await this._startRuntime(id);
        this._setState(id, 'enabled', null);
      } catch (error) {
        if (runtime) await this._disposeRuntime(runtime);
        this._recordFailure(id, error);
        throw error;
      }
      return { module: this._summary(this._row(id)) };
    });
  }

  _openModuleDatabase(runtime, manifest) {
    fs.mkdirSync(this.modulesRoot, { recursive: true, mode: 0o700 });
    const expected = `modules/${manifest.id}.db`;
    const dbPath = path.join(this.dataDir, expected);
    if (
      manifest.dataFile !== expected ||
      path.dirname(dbPath) !== this.modulesRoot ||
      path.basename(dbPath) !== `${manifest.id}.db`
    ) {
      throw new AppError(409, 'MODULE_DATAFILE_INVALID', 'dataFile 必须精确为 modules/<id>.db。');
    }
    const db = new DatabaseSync(dbPath);
    try {
      db.exec('PRAGMA foreign_keys = ON');
      db.exec('PRAGMA journal_mode = WAL');
      db.exec('PRAGMA synchronous = FULL');
      db.exec('PRAGMA busy_timeout = 5000');
    } catch (error) {
      db.close();
      throw error;
    }
    runtime.dbHandle = db;
    runtime.dbPath = dbPath;
  }

  _applyMigrations(runtime, manifest) {
    const db = runtime.dbHandle;
    const moduleId = manifest.id;
    const directory = path.join(this.modulesRoot, moduleId, 'migrations');
    const files = manifest.migrations.map((filename) => ({
      filename,
      version: Number(filename.slice(0, 3)),
      sqlPath: path.join(directory, filename),
    }));
    const records = this.db
      .prepare('SELECT module_id, version, filename, checksum FROM module_migrations WHERE module_id = ? ORDER BY version')
      .all(moduleId);
    const recordByVersion = new Map(records.map((record) => [record.version, record]));
    const expectedVersions = new Set(files.map((file) => file.version));
    for (const record of records) {
      if (!expectedVersions.has(record.version)) {
        throw new AppError(
          409,
          'MIGRATION_HISTORY_MISMATCH',
          `模块 ${moduleId} 已记录版本 ${record.version}，但 manifest 不再声明该迁移。`,
        );
      }
    }
    const pending = [];
    for (const file of files) {
      let sqlBytes;
      try {
        sqlBytes = fs.readFileSync(file.sqlPath);
        if (!fs.statSync(file.sqlPath).isFile()) throw new Error('不是普通文件');
      } catch (error) {
        throw new AppError(
          422,
          'MODULE_MIGRATION_MISSING',
          `无法读取迁移 ${file.filename}：${messageOf(error)}`,
        );
      }
      // Accept either LF or CRLF digests for existing migration records: a
      // backup created on another machine may record LF while a Windows
      // checkout has CRLF (older local databases may record the CRLF digest).
      // New records always use the canonical LF digest so backups stay portable.
      const sqlText = sqlBytes.toString('utf8').replace(/\r\n?/g, '\n');
      file.checksum = crypto.createHash('sha256').update(sqlText, 'utf8').digest('hex');
      const crlfChecksum = crypto.createHash('sha256').update(sqlText.replace(/\n/g, '\r\n'), 'utf8').digest('hex');
      const record = recordByVersion.get(file.version);
      if (record) {
        const checksumMatches = record.checksum === file.checksum || record.checksum === crlfChecksum;
        if (record.filename !== file.filename || !checksumMatches) {
          throw new AppError(
            409,
            'MIGRATION_HISTORY_MISMATCH',
            `迁移 ${file.filename} 的内容或文件名与已应用记录不一致；已应用的迁移不可改写。`,
          );
        }
      } else {
        pending.push({ ...file, sql: sqlText });
      }
    }

    for (const file of pending) {
      let inTransaction = false;
      try {
        // SQLite's official table-rebuild procedure needs foreign key
        // enforcement disabled outside the transaction. Check every pending
        // migration before commit so this cannot leave hidden violations.
        db.exec('PRAGMA foreign_keys = OFF');
        db.exec('BEGIN IMMEDIATE');
        inTransaction = true;
        db.exec(file.sql);
        const violations = db.prepare('PRAGMA foreign_key_check').all();
        if (violations.length > 0) {
          const first = violations[0];
          throw new Error(
            `foreign_key_check 未通过（表 ${first.table}，行 ${first.rowid ?? '未知'}）`,
          );
        }
        this.db
          .prepare(
            'INSERT INTO module_migrations (module_id, version, filename, checksum, applied_at) VALUES (?, ?, ?, ?, ?)',
          )
          .run(moduleId, file.version, file.filename, file.checksum, this._nowIso());
        db.exec('COMMIT');
        inTransaction = false;
      } catch (error) {
        if (inTransaction) {
          try {
            db.exec('ROLLBACK');
          } catch {
            // Keep the original migration error.
          }
        }
        throw new AppError(
          422,
          'MODULE_MIGRATION_FAILED',
          `模块 ${moduleId} 的迁移 ${file.filename} 执行失败：${messageOf(error)}`,
        );
      } finally {
        try {
          db.exec('PRAGMA foreign_keys = ON');
        } catch {
          // Preserve the migration error; normal connections are reset on close.
        }
      }
    }
  }

  _serverContext(runtime, manifest) {
    const manager = this;
    const id = manifest.id;
    const route = (method, routePath, handler) => {
      if (runtime.phase !== 'enabling') {
        throw new AppError(409, 'MODULE_NOT_ACTIVE', '模块已不在注册阶段，不能新增路由。');
      }
      if (typeof handler !== 'function') {
        throw new AppError(400, 'ROUTE_INVALID', '路由处理函数必须是函数。');
      }
      if (!ROUTE_METHODS.includes(method)) {
        throw new AppError(400, 'ROUTE_INVALID', `不支持的 HTTP 方法：${method}`);
      }
      const normalized = normalizeRoutePath(routePath);
      if (runtime.routes.some((existing) => existing.method === method && existing.path === normalized)) {
        throw new AppError(409, 'ROUTE_CONFLICT', `路由重复：${method} ${normalized}`);
      }
      const record = {
        method,
        path: normalized,
        handler,
        paramNames: [],
      };
      compileRoute(record);
      runtime.routes.push(record);
    };
    const router = {
      add: (method, routePath, handler) => route(String(method).toUpperCase(), routePath, handler),
      route: (definition) => {
        if (!isPlainObject(definition)) {
          throw new AppError(400, 'ROUTE_INVALID', 'router.route 需要 { method, path, handler }。');
        }
        route(String(definition.method ?? '').toUpperCase(), definition.path, definition.handler);
      },
    };
    for (const method of ROUTE_METHODS) {
      router[method.toLowerCase()] = (routePath, handler) => route(method, routePath, handler);
    }
    const services = {
      provide: (name, value) => manager._provideService(runtime, name, value),
      get: (name) => manager._getService(runtime, name),
    };
    const configured = this.moduleConfig instanceof Map ? this.moduleConfig.get(id) : undefined;
    return {
      db: runtime.dbHandle,
      router,
      services,
      config: Object.freeze({ ...(isPlainObject(configured) ? configured : {}) }),
      logger: makeLogger(id, this.logger),
      onDispose: (fn) => {
        if (typeof fn !== 'function') {
          throw new AppError(400, 'MODULE_DISPOSE_INVALID', 'onDispose 需要清理函数。');
        }
        runtime.cleanupFns.push({ source: 'onDispose', fn });
      },
    };
  }

  _clientContext(runtime, manifest) {
    const manager = this;
    const id = manifest.id;
    return {
      slot: {
        register: (slotName, descriptor) => {
          if (runtime.phase !== 'enabling') {
            throw new AppError(409, 'MODULE_NOT_ACTIVE', '模块已不在注册阶段，不能注册 slot。');
          }
          const pending = manager.slots.pending(id, manifest.uiSlots, slotName, descriptor);
          runtime.pendingSlots.push(pending);
          return () => {
            manager.slots.removeOwner(id);
          };
        },
      },
      onDispose: (fn) => {
        if (typeof fn !== 'function') {
          throw new AppError(400, 'MODULE_DISPOSE_INVALID', 'onDispose 需要清理函数。');
        }
        runtime.cleanupFns.push({ source: 'onDispose', fn });
      },
    };
  }

  _provideService(runtime, name, value) {
    if (runtime.phase !== 'enabling') {
      throw new AppError(409, 'MODULE_NOT_ACTIVE', '只有在模块注册阶段才能 provide 服务。');
    }
    if (!runtime.manifest.provides.includes(name)) {
      throw new AppError(
        403,
        'SERVICE_NOT_DECLARED',
        `模块 ${runtime.id} 未在 manifest.provides 中声明服务 ${String(name)}。`,
      );
    }
    if (value === undefined) {
      throw new AppError(400, 'SERVICE_VALUE_INVALID', 'provide 的服务值不能是 undefined。');
    }
    const existing = this.serviceProviders.get(name);
    if (existing && (existing.runtime.phase === 'active' || existing.runtime.phase === 'enabling')) {
      throw new AppError(
        409,
        'SERVICE_ALREADY_PROVIDED',
        `服务 ${name} 已由模块 ${existing.runtime.id} 提供。`,
      );
    }
    this.serviceProviders.set(name, { runtime, value });
    return value;
  }

  _getService(runtime, name) {
    if (runtime.phase !== 'active' && runtime.phase !== 'enabling') {
      throw new AppError(
        503,
        'SERVICE_UNAVAILABLE',
        '调用方模块当前未启用，不能获取跨模块服务。',
      );
    }
    if (!runtime.manifest.consumes.includes(name) && !runtime.manifest.provides.includes(name)) {
      throw new AppError(
        403,
        'SERVICE_NOT_DECLARED',
        `模块 ${runtime.id} 未在 manifest.consumes 中声明服务 ${String(name)}。`,
      );
    }
    const provider = this.serviceProviders.get(name);
    if (!provider || provider.runtime.phase !== 'active') {
      throw new AppError(
        503,
        'SERVICE_UNAVAILABLE',
        `服务 ${name} 的提供方当前未启用。`,
      );
    }
    return provider.value;
  }

  _commitSlots(runtime) {
    const pendingKeys = new Set();
    this.slots.commit(runtime.id, runtime.pendingSlots, pendingKeys);
    runtime.pendingSlots = [];
  }

  async _startRuntime(id) {
    const row = this._row(id);
    if (!row) throw new AppError(404, 'MODULE_NOT_FOUND', '模块不存在。');
    const manifest = this._readValidManifest(row);
    const runtime = {
      id,
      manifest,
      phase: 'enabling',
      activeRequests: 0,
      idleWaiters: new Set(),
      routes: [],
      pendingSlots: [],
      cleanupFns: [],
      dbHandle: null,
      dbPath: null,
      disposePromise: null,
    };
    this.runtimes.set(id, runtime);
    try {
      this._openModuleDatabase(runtime, manifest);
      this._applyMigrations(runtime, manifest);
      const cacheSuffix = `?cadence-generation=${++importGeneration}&instance=${importInstance}`;
      const serverUrl = `${pathToFileURL(path.join(this.modulesRoot, id, 'server', 'index.js')).href}${cacheSuffix}`;
      const clientUrl = `${pathToFileURL(path.join(this.modulesRoot, id, 'client', 'index.js')).href}${cacheSuffix}`;
      let serverModule;
      let clientModule;
      try {
        serverModule = await import(serverUrl);
      } catch (error) {
        throw new AppError(
          422,
          'MODULE_ENTRY_INVALID',
          `无法加载 ${id}/server/index.js：${messageOf(error)}`,
        );
      }
      if (typeof serverModule.register !== 'function') {
        throw new AppError(422, 'MODULE_ENTRY_INVALID', 'server/index.js 必须导出 register(ctx)。');
      }
      const serverResult = await serverModule.register(
        this._serverContext(runtime, manifest),
      );
      if (serverResult !== undefined && typeof serverResult !== 'function') {
        throw new AppError(
          422,
          'MODULE_DISPOSE_INVALID',
          'server register(ctx) 只能返回 dispose 函数或 undefined。',
        );
      }
      if (typeof serverResult === 'function') {
        runtime.cleanupFns.push({ source: 'server.dispose', fn: serverResult });
      }
      try {
        clientModule = await import(clientUrl);
      } catch (error) {
        throw new AppError(
          422,
          'MODULE_ENTRY_INVALID',
          `无法加载 ${id}/client/index.js：${messageOf(error)}`,
        );
      }
      if (typeof clientModule.register !== 'function') {
        throw new AppError(422, 'MODULE_ENTRY_INVALID', 'client/index.js 必须导出 register(ctx)。');
      }
      const clientResult = await clientModule.register(this._clientContext(runtime, manifest));
      if (clientResult !== undefined && typeof clientResult !== 'function') {
        throw new AppError(
          422,
          'MODULE_DISPOSE_INVALID',
          'client register(ctx) 只能返回 dispose 函数或 undefined。',
        );
      }
      if (typeof clientResult === 'function') {
        runtime.cleanupFns.push({ source: 'client.dispose', fn: clientResult });
      }
      this._commitSlots(runtime);
      runtime.phase = 'active';
      return runtime;
    } catch (error) {
      const cleanupErrors = await this._disposeRuntime(runtime);
      if (error instanceof AppError) {
        if (cleanupErrors.length) error.cleanupErrors = cleanupErrors;
        throw error;
      }
      const wrapped = new AppError(
        422,
        'MODULE_ENABLE_FAILED',
        `模块 ${id} 启用失败：${messageOf(error)}`,
      );
      if (cleanupErrors.length) wrapped.cleanupErrors = cleanupErrors;
      throw wrapped;
    }
  }

  async _disposeRuntime(runtime) {
    if (runtime.disposePromise) return runtime.disposePromise;
    runtime.phase = 'disposing';
    runtime.disposePromise = (async () => {
      const problems = [];
      const cleanup = runtime.cleanupFns;
      runtime.cleanupFns = [];
      for (let i = cleanup.length - 1; i >= 0; i--) {
        try {
          await cleanup[i].fn();
        } catch (error) {
          problems.push(`${runtime.id} 清理函数（${cleanup[i].source}）失败：${messageOf(error)}`);
        }
      }
      for (const [name, provider] of this.serviceProviders) {
        if (provider.runtime === runtime) this.serviceProviders.delete(name);
      }
      this.slots.removeOwner(runtime.id);
      runtime.routes.length = 0;
      this.runtimes.delete(runtime.id);
      if (runtime.dbHandle) {
        try {
          runtime.dbHandle.close();
        } catch (error) {
          problems.push(`${runtime.id} 数据库句柄关闭失败：${messageOf(error)}`);
        }
        runtime.dbHandle = null;
      }
      runtime.phase = 'disposed';
      return problems;
    })();
    return runtime.disposePromise;
  }

  _waitForIdle(runtime) {
    if (runtime.activeRequests === 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let timer;
      const onIdle = () => {
        clearTimeout(timer);
        runtime.idleWaiters.delete(onIdle);
        resolve();
      };
      runtime.idleWaiters.add(onIdle);
      timer = setTimeout(() => {
        runtime.idleWaiters.delete(onIdle);
        reject(
          new AppError(
            409,
            'MODULE_DRAIN_TIMEOUT',
            `等待模块 ${runtime.id} 进行中的请求完成超时。`,
          ),
        );
      }, this.drainTimeoutMs);
      timer.unref?.();
    });
  }

  _releaseRequest(runtime) {
    runtime.activeRequests = Math.max(0, runtime.activeRequests - 1);
    if (runtime.activeRequests === 0) {
      for (const onIdle of [...runtime.idleWaiters]) onIdle();
    }
  }

  async _stopRuntime(id, nextState) {
    const runtime = this.runtimes.get(id);
    if (!runtime || runtime.phase !== 'active') {
      throw new AppError(409, 'MODULE_NOT_ACTIVE', '模块没有正在运行的实例。');
    }
    runtime.phase = 'draining';
    try {
      await this._waitForIdle(runtime);
    } catch (error) {
      runtime.phase = 'active';
      throw error;
    }
    const problems = await this._disposeRuntime(runtime);
    this._setState(id, nextState, null);
    return problems;
  }

  async disable(id) {
    return this._exclusive(async () => {
      const row = typeof id === 'string' ? this._row(id) : null;
      if (!row) throw new AppError(404, 'MODULE_NOT_FOUND', '模块不存在。');
      if (row.state !== 'enabled') {
        throw new AppError(409, 'MODULE_NOT_ENABLED', '只有已启用的模块可以停用。');
      }
      const cleanupErrors = await this._stopRuntime(id, 'disabled');
      return { module: this._summary(this._row(id)), cleanupErrors };
    });
  }

  async uninstall(id) {
    return this._exclusive(async () => {
      const row = typeof id === 'string' ? this._row(id) : null;
      if (!row) throw new AppError(404, 'MODULE_NOT_FOUND', '模块不存在。');
      if (row.state === 'invalid') {
        throw new AppError(409, 'MODULE_INVALID', row.error || '无效模块不能执行卸载。');
      }
      let cleanupErrors = [];
      if (row.state === 'enabled') {
        cleanupErrors = await this._stopRuntime(id, 'discovered');
      } else if (row.state === 'disabled') {
        this._setState(id, 'discovered', null);
      } else if (row.state !== 'discovered') {
        throw new AppError(409, 'MODULE_STATE_INVALID', `当前状态 ${row.state} 不能卸载。`);
      }
      return {
        module: this._summary(this._row(id)),
        dataRetained: true,
        cleanupErrors,
      };
    });
  }

  async preparePurge(id) {
    return this._exclusive(() => {
      const row = typeof id === 'string' ? this._row(id) : null;
      if (!row) throw new AppError(404, 'MODULE_NOT_FOUND', '模块不存在。');
      if (row.state === 'enabled') {
        throw new AppError(409, 'MODULE_ENABLED', '请先停用模块，再发起 purge。');
      }
      const timestamp = this.now();
      for (const [key, ticket] of this.purgeTickets) {
        if (ticket.expiresAtMs <= timestamp) this.purgeTickets.delete(key);
      }
      const confirmationToken = crypto.randomBytes(24).toString('base64url');
      const expiresAtMs = timestamp + this.purgeConfirmationTtlMs;
      this.purgeTickets.set(confirmationToken, {
        moduleId: id,
        expiresAtMs,
      });
      return {
        moduleId: id,
        confirmationToken,
        expiresAt: new Date(expiresAtMs).toISOString(),
        dataFile: `modules/${id}.db`,
        backupDirectory: 'backups/module-purge',
      };
    });
  }

  async purge(id, body) {
    return this._exclusive(async () => {
      const token = isPlainObject(body) ? body.confirmationToken : undefined;
      if (typeof token !== 'string' || !token || body.confirmModuleId !== id) {
        throw new AppError(
          400,
          'PURGE_CONFIRMATION_REQUIRED',
          'purge 需要二次确认：提交 confirmationToken 与 confirmModuleId（必须等于模块 id）。',
        );
      }
      const ticket = this.purgeTickets.get(token);
      if (!ticket) {
        throw new AppError(409, 'PURGE_CONFIRMATION_INVALID', 'purge 确认令牌无效或已使用。');
      }
      this.purgeTickets.delete(token);
      if (ticket.expiresAtMs <= this.now()) {
        throw new AppError(409, 'PURGE_CONFIRMATION_EXPIRED', 'purge 确认令牌已过期，请重新确认。');
      }
      if (ticket.moduleId !== id) {
        throw new AppError(409, 'PURGE_CONFIRMATION_INVALID', 'purge 确认令牌不属于该模块。');
      }
      const row = typeof id === 'string' ? this._row(id) : null;
      if (!row) throw new AppError(404, 'MODULE_NOT_FOUND', '模块不存在。');
      if (row.state === 'enabled') {
        throw new AppError(409, 'MODULE_ENABLED', '请先停用模块，再执行 purge。');
      }

      const dbPath = path.join(this.modulesRoot, `${id}.db`);
      const sidecars = [`${dbPath}-wal`, `${dbPath}-shm`];
      const existing = [dbPath, ...sidecars].filter((candidate) => fs.existsSync(candidate));
      let backupPath = null;
      if (fs.existsSync(dbPath)) {
        const backupDirectory = path.join(this.dataDir, 'backups', 'module-purge');
        fs.mkdirSync(backupDirectory, { recursive: true, mode: 0o700 });
        const stamp = new Date(this.now()).toISOString().replace(/[:.]/g, '-');
        backupPath = path.join(
          backupDirectory,
          `${id}-${stamp}-${crypto.randomBytes(4).toString('hex')}.db`,
        );
        let source;
        try {
          source = new DatabaseSync(dbPath);
          await sqliteBackup(source, backupPath);
        } catch (error) {
          try {
            fs.rmSync(backupPath, { force: true });
          } catch {
            // Keep the original backup error.
          }
          throw new AppError(
            500,
            'MODULE_PURGE_BACKUP_FAILED',
            `purge 前备份模块库失败，未删除任何数据：${messageOf(error)}`,
          );
        } finally {
          try {
            source?.close();
          } catch {
            // The backup result is checked independently below.
          }
        }
        let integrity = null;
        try {
          fs.chmodSync(backupPath, 0o600);
          const copy = new DatabaseSync(backupPath, { readOnly: true });
          try {
            const rowCheck = copy.prepare('PRAGMA integrity_check').get();
            integrity = rowCheck?.integrity_check ?? null;
          } finally {
            copy.close();
          }
        } catch (error) {
          throw new AppError(
            500,
            'MODULE_PURGE_BACKUP_FAILED',
            `purge 前备份校验失败，未删除任何数据：${messageOf(error)}`,
          );
        }
        if (integrity !== 'ok') {
          throw new AppError(
            500,
            'MODULE_PURGE_BACKUP_FAILED',
            `purge 前备份 integrity_check 未返回 ok，未删除任何数据：${String(integrity)}`,
          );
        }
      }

      for (const candidate of existing) {
        fs.rmSync(candidate, { force: true });
      }
      this.db.prepare('DELETE FROM module_migrations WHERE module_id = ?').run(id);
      if (row.state !== 'invalid') this._setState(id, 'discovered', null);
      return {
        moduleId: id,
        purged: true,
        backupPath,
        backupIntegrity: backupPath ? 'ok' : null,
        deleted: existing.map((candidate) => path.relative(this.dataDir, candidate)),
        module: this._summary(this._row(id)),
      };
    });
  }

  /**
   * Fastify wildcard gateway. It authenticates through the app's global
   * onRequest hook first, then forwards only to an active module and counts
   * the request until the handler settles.
   */
  async dispatch(request, reply) {
    const rawUrl = request.raw.url || '/';
    const rawPath = rawUrl.split('?')[0];
    const apiPrefix = '/api/v1/m/';
    if (!rawPath.startsWith(apiPrefix)) {
      throw new AppError(404, 'NOT_FOUND', '接口不存在。');
    }
    const rawRest = rawPath.slice(apiPrefix.length);
    const slash = rawRest.indexOf('/');
    if (slash <= 0) throw new AppError(404, 'NOT_FOUND', '接口不存在。');
    const moduleId = decodeSegment(rawRest.slice(0, slash));
    const restPath = rawRest.slice(slash) || '/';
    const runtime = this.runtimes.get(moduleId);
    if (!runtime || runtime.phase !== 'active') {
      throw new AppError(404, 'NOT_FOUND', '接口或模块不存在，或模块未启用。');
    }
    let route;
    let params = {};
    const wanted = restPath.length > 1 && restPath.endsWith('/') ? restPath.slice(0, -1) : restPath;
    for (const candidate of runtime.routes) {
      if (candidate.method !== request.method) continue;
      const parts = wanted === '/' ? [] : wanted.slice(1).split('/');
      if (parts.length !== candidate.segments.length) continue;
      let matched = true;
      const candidateParams = {};
      for (let i = 0; i < parts.length; i++) {
        const template = candidate.segments[i];
        const actual = decodeSegment(parts[i]);
        if (template.startsWith(':')) {
          candidateParams[template.slice(1)] = actual;
        } else if (template !== actual) {
          matched = false;
          break;
        }
      }
      if (matched) {
        route = candidate;
        params = candidateParams;
        break;
      }
    }
    if (!route) throw new AppError(404, 'NOT_FOUND', '接口不存在。');
    // Make the matched parameters available through the standard Fastify
    // request.params object while the module owns the handler.
    request.params = { ...(isPlainObject(request.params) ? request.params : {}), ...params };
    runtime.activeRequests++;
    try {
      return await route.handler(request, reply);
    } finally {
      this._releaseRequest(runtime);
    }
  }

  async shutdown() {
    return this._exclusive(async () => {
      const problems = [];
      for (const runtime of [...this.runtimes.values()]) {
        if (runtime.phase === 'active') {
          runtime.phase = 'draining';
          try {
            await this._waitForIdle(runtime);
          } catch (error) {
            problems.push(`${runtime.id} 关闭时等待请求超时：${messageOf(error)}`);
          }
        }
        problems.push(...(await this._disposeRuntime(runtime)));
      }
      this.purgeTickets.clear();
      return problems;
    });
  }
}
