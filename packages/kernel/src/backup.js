import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { AppError } from './errors.js';
import { KERNEL_CORE_VERSION, MODULE_ID_PATTERN } from './manifest.js';

export const BACKUP_FORMAT = 'cadence-backup';
export const BACKUP_FORMAT_VERSION = 1;
export const DEFAULT_BACKUP_RETENTION = 14;
export const DEFAULT_BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;
export const DEFAULT_MAX_UNCOMPRESSED_BYTES = 256 * 1024 * 1024;

const MAX_DATABASES = 128;
const MAX_MANIFEST_BYTES = 1024 * 1024;
const ARCHIVE_NAME = /^cadence-backup-(\d{13})-([a-f0-9]{8})\.zip$/;
const ARCHIVE_ENTRY = /^(?:manifest\.json|core\.db|modules\/[a-z][a-z0-9-]{0,31}\.db|orphan\/[a-z0-9][a-z0-9-]{0,80}\.db)$/;
const SHA256 = /^[a-f0-9]{64}$/;
const MANAGED_FILE = /^[a-z0-9][a-z0-9._-]{0,120}\.db(?:-(?:wal|shm|journal))?$/i;
const SQLITE_SIDECARS = ['-wal', '-shm', '-journal'];

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

function digest(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function invalidPackage(detail) {
  return new AppError(422, 'RESTORE_PACKAGE_INVALID', `备份包无效：${detail}`);
}

function wrapUnexpected(error, code, message) {
  if (error instanceof AppError) return error;
  return new AppError(500, code, `${message}${messageOf(error)}`);
}

/**
 * Coordinates backup, restore and the write gate. Restore never edits a live
 * database: it closes the complete stack through the lifecycle callbacks,
 * validates and prepares files, then swaps files with an in-process rollback
 * journal. It deliberately keeps no persistent restore-state machine.
 */
export class MaintenanceService {
  constructor(options) {
    this.dataDir = path.resolve(options.dataDir);
    this.now = options.now ?? (() => Date.now());
    this.retentionCount = options.retentionCount ?? DEFAULT_BACKUP_RETENTION;
    this.intervalMs = options.intervalMs ?? DEFAULT_BACKUP_INTERVAL_MS;
    this.maxArchiveBytes = options.maxArchiveBytes ?? DEFAULT_MAX_ARCHIVE_BYTES;
    this.maxUncompressedBytes = options.maxUncompressedBytes ?? DEFAULT_MAX_UNCOMPRESSED_BYTES;
    this.supportedCoreVersions = new Set(options.supportedCoreVersions ?? [1, 2]);
    this.closeDatabases = options.closeDatabases;
    this.reopenDatabases = options.reopenDatabases;
    this.logger = options.logger ?? null;
    this.hooks = options.hooks ?? {};
    this.active = false;
    this.ordinaryInFlight = 0;
    this.idleWaiters = new Set();
    this.drainTimeoutMs = options.drainTimeoutMs ?? 15_000;
    this.timer = null;
    this.backupsRoot = path.join(this.dataDir, 'backups');
    this.fullRoot = path.join(this.backupsRoot, 'full');
    this.preRestoreRoot = path.join(this.backupsRoot, 'pre-restore');
    if (!Number.isInteger(this.retentionCount) || this.retentionCount < 1) {
      throw new Error('Backup retention must be a positive integer.');
    }
    if (!Number.isFinite(this.intervalMs) || this.intervalMs <= 0) {
      throw new Error('Backup interval must be positive milliseconds.');
    }
    if (!Number.isInteger(this.maxArchiveBytes) || this.maxArchiveBytes < 1024) {
      throw new Error('Backup archive size limit is invalid.');
    }
    if (!Number.isInteger(this.maxUncompressedBytes) || this.maxUncompressedBytes < this.maxArchiveBytes) {
      throw new Error('Backup uncompressed size limit must be at least the archive limit.');
    }
  }

  /** An ordinary request entered the middleware stack. */
  enterRequest() {
    this.ordinaryInFlight += 1;
  }

  leaveRequest() {
    this.ordinaryInFlight = Math.max(0, this.ordinaryInFlight - 1);
    if (this.ordinaryInFlight === 0) {
      for (const wake of [...this.idleWaiters]) wake();
    }
  }

  _waitForIdle() {
    if (this.ordinaryInFlight === 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let timer;
      const wake = () => {
        clearTimeout(timer);
        this.idleWaiters.delete(wake);
        resolve();
      };
      this.idleWaiters.add(wake);
      timer = setTimeout(() => {
        this.idleWaiters.delete(wake);
        reject(new AppError(503, 'MAINTENANCE_DRAIN_TIMEOUT', '等待进行中的请求完成超时，请稍后重试。', { 'Retry-After': '1' }));
      }, this.drainTimeoutMs);
      timer.unref?.();
    });
  }

  async _withMaintenance(task) {
    if (this.active) {
      throw new AppError(409, 'MAINTENANCE_IN_PROGRESS', '已有备份或恢复操作正在进行。', { 'Retry-After': '1' });
    }
    this.active = true;
    try {
      await this._waitForIdle();
      return await task();
    } finally {
      this.active = false;
    }
  }

  startSchedule() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.createBackup({ kind: 'scheduled' }).catch((error) => {
        if (this.logger && typeof this.logger.warn === 'function') {
          this.logger.warn('[cadence:backup] 定时备份失败', messageOf(error));
        }
      });
    }, this.intervalMs);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  _archiveFiles(directory) {
    if (!fs.existsSync(directory)) return [];
    return fs.readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && ARCHIVE_NAME.test(entry.name))
      .map((entry) => {
        const stat = fs.statSync(path.join(directory, entry.name));
        return { entry, stat };
      })
      .sort((a, b) => (b.stat.mtimeMs - a.stat.mtimeMs) || b.entry.name.localeCompare(a.entry.name));
  }

  listBackups() {
    const collect = (directory, source) => this._archiveFiles(directory).map(({ entry, stat }) => {
      const match = ARCHIVE_NAME.exec(entry.name);
      return {
        id: entry.name,
        filename: entry.name,
        createdAt: new Date(Number(match[1])).toISOString(),
        createdAtMs: Number(match[1]),
        sizeBytes: stat.size,
        source,
      };
    });
    const backups = [
      ...collect(this.fullRoot, 'backup'),
      ...collect(this.preRestoreRoot, 'pre-restore'),
    ]
      .sort((a, b) => (b.createdAtMs - a.createdAtMs) || b.filename.localeCompare(a.filename))
      .map(({ createdAtMs: _createdAtMs, ...backup }) => backup);
    return {
      backups,
      schedule: {
        intervalMs: this.intervalMs,
        retentionCount: this.retentionCount,
        running: Boolean(this.timer),
      },
    };
  }

  readBackup(filename) {
    if (typeof filename !== 'string' || !ARCHIVE_NAME.test(filename)) {
      throw new AppError(404, 'BACKUP_NOT_FOUND', '备份文件不存在。');
    }
    for (const directory of [this.fullRoot, this.preRestoreRoot]) {
      const archivePath = path.join(directory, filename);
      if (fs.existsSync(archivePath) && fs.statSync(archivePath).isFile()) {
        return { filename, bytes: fs.readFileSync(archivePath) };
      }
    }
    throw new AppError(404, 'BACKUP_NOT_FOUND', '备份文件不存在。');
  }

  _prune(directory, keep) {
    try {
      const files = this._archiveFiles(directory);
      for (const { entry } of files.slice(keep)) {
        fs.rmSync(path.join(directory, entry.name), { force: true });
      }
    } catch (error) {
      if (this.logger && typeof this.logger.warn === 'function') {
        this.logger.warn('[cadence:backup] 清理过期备份失败', messageOf(error));
      }
    }
  }

  async createBackup({ kind = 'manual' } = {}) {
    return this._withMaintenance(() => this._createArchive(kind));
  }

  async _snapshotDatabase(sourcePath, destinationPath) {
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true, mode: 0o700 });
    let source;
    try {
      source = new DatabaseSync(sourcePath);
      await sqliteBackup(source, destinationPath);
    } catch (error) {
      for (const suffix of ['', ...SQLITE_SIDECARS]) fs.rmSync(`${destinationPath}${suffix}`, { force: true });
      throw error;
    } finally {
      try { source?.close(); } catch { /* backup validation decides trust */ }
    }
    try { fs.chmodSync(destinationPath, 0o600); } catch { /* best effort on Windows */ }
  }

  _sqliteIntegrity(filePath, readOnly = true) {
    const db = new DatabaseSync(filePath, readOnly ? { readOnly: true } : {});
    try {
      const row = db.prepare('PRAGMA integrity_check').get();
      return row?.integrity_check ?? null;
    } finally {
      db.close();
    }
  }

  async _createArchive(kind) {
    const directory = kind === 'pre-restore' ? this.preRestoreRoot : this.fullRoot;
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const workDir = fs.mkdtempSync(path.join(this.dataDir, '.cadence-backup-'));
    const snapshots = path.join(workDir, 'snapshots');
    let archivePath = null;
    let temporaryPath = null;
    try {
      const sources = [{ kind: 'core', id: 'core', relative: 'core.db', source: path.join(this.dataDir, 'core.db') }];
      const modulesRoot = path.join(this.dataDir, 'modules');
      if (fs.existsSync(modulesRoot)) {
        for (const entry of fs.readdirSync(modulesRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          if (!entry.isFile()) continue;
          const match = /^([a-z][a-z0-9-]{0,31})\.db$/.exec(entry.name);
          if (!match) continue;
          sources.push({ kind: 'module', id: match[1], relative: `modules/${entry.name}`, source: path.join(modulesRoot, entry.name) });
        }
      }
      const orphanRoot = path.join(this.dataDir, 'orphan');
      if (fs.existsSync(orphanRoot)) {
        for (const entry of fs.readdirSync(orphanRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          if (!entry.isFile()) continue;
          const match = /^([a-z0-9][a-z0-9-]{0,80})\.db$/.exec(entry.name);
          if (!match) continue;
          sources.push({ kind: 'orphan', id: match[1], relative: `orphan/${entry.name}`, source: path.join(orphanRoot, entry.name) });
        }
      }
      if (!fs.existsSync(sources[0].source)) {
        throw new AppError(500, 'BACKUP_FAILED', '无法备份：内核数据库文件不存在。');
      }

      const databases = [];
      const payload = {};
      for (const item of sources) {
        const snapshot = path.join(snapshots, item.relative);
        try {
          await this._snapshotDatabase(item.source, snapshot);
        } catch (error) {
          throw wrapUnexpected(error, 'BACKUP_FAILED', `备份 ${item.relative} 失败：`);
        }
        let integrity;
        try {
          integrity = this._sqliteIntegrity(snapshot);
        } catch (error) {
          throw wrapUnexpected(error, 'BACKUP_FAILED', `校验备份 ${item.relative} 失败：`);
        }
        if (integrity !== 'ok') {
          throw new AppError(500, 'BACKUP_FAILED', `备份 ${item.relative} 的 integrity_check 未返回 ok：${String(integrity)}`);
        }
        const bytes = fs.readFileSync(snapshot);
        payload[item.relative] = bytes;
        databases.push({
          kind: item.kind,
          id: item.id,
          path: item.relative,
          sizeBytes: bytes.byteLength,
          sha256: digest(bytes),
          integrity: 'ok',
        });
      }

      const nowMs = this.now();
      const createdAt = new Date(nowMs).toISOString();
      const manifest = {
        format: BACKUP_FORMAT,
        version: BACKUP_FORMAT_VERSION,
        createdAt,
        createdBy: { name: 'Cadence', coreVersion: KERNEL_CORE_VERSION },
        databases,
      };
      const manifestBytes = strToU8(`${JSON.stringify(manifest, null, 2)}\n`);
      const zipped = { 'manifest.json': manifestBytes, ...payload };
      let archive;
      try {
        archive = zipSync(zipped, { level: 6 });
      } catch (error) {
        throw wrapUnexpected(error, 'BACKUP_FAILED', '生成备份压缩包失败：');
      }
      if (archive.byteLength > this.maxArchiveBytes) {
        throw new AppError(500, 'BACKUP_FAILED', `备份压缩包超过 ${this.maxArchiveBytes} 字节上限，未生成备份。`);
      }
      const filename = `cadence-backup-${nowMs}-${crypto.randomBytes(4).toString('hex')}.zip`;
      archivePath = path.join(directory, filename);
      temporaryPath = path.join(directory, `.${filename}.${crypto.randomBytes(4).toString('hex')}.tmp`);
      fs.writeFileSync(temporaryPath, archive, { flag: 'wx', mode: 0o600 });
      try { fs.chmodSync(temporaryPath, 0o600); } catch { /* Windows does not implement POSIX permission bits */ }
      fs.renameSync(temporaryPath, archivePath);
      temporaryPath = null;
      this._prune(directory, this.retentionCount);
      return {
        id: filename,
        filename,
        kind,
        createdAt,
        sizeBytes: archive.byteLength,
        sha256: digest(archive),
        databases: databases.map(({ kind: databaseKind, id, path: relative, sizeBytes, sha256 }) => ({
          kind: databaseKind, id, path: relative, sizeBytes, sha256,
        })),
      };
    } finally {
      if (temporaryPath) fs.rmSync(temporaryPath, { force: true });
      try { fs.rmSync(workDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 30 }); } catch { /* temp cleanup is best effort */ }
    }
  }

  _unpackAndValidate(bytes, workDir) {
    if (!Buffer.isBuffer(bytes) || bytes.byteLength === 0) {
      throw invalidPackage('请上传非空的 application/zip 备份文件。');
    }
    if (bytes.byteLength > this.maxArchiveBytes) {
      throw new AppError(413, 'PAYLOAD_TOO_LARGE', '备份文件超过上传大小限制。');
    }
    const seen = new Set();
    let total = 0;
    const maxUncompressedBytes = this.maxUncompressedBytes;
    let files;
    try {
      files = unzipSync(new Uint8Array(bytes), {
        filter(info) {
          const name = info.name;
          if (typeof name !== 'string' || !ARCHIVE_ENTRY.test(name)) {
            throw invalidPackage(`包含不允许的条目 ${String(name)}。`);
          }
          if (seen.has(name)) throw invalidPackage(`条目重复：${name}。`);
          if (!Number.isSafeInteger(info.originalSize) || info.originalSize < 0) {
            throw invalidPackage(`条目大小非法：${name}。`);
          }
          total += info.originalSize;
          if (total > maxUncompressedBytes) {
            throw new AppError(413, 'PAYLOAD_TOO_LARGE', '备份包解压后的大小超过安全上限。');
          }
          if (seen.size >= MAX_DATABASES + 1) throw invalidPackage('条目数量超过上限。');
          seen.add(name);
          return true;
        },
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw invalidPackage(`ZIP 无法解析（${messageOf(error)}）。`);
    }
    if (!seen.has('manifest.json') || !seen.has('core.db')) {
      throw invalidPackage('缺少 manifest.json 或 core.db。');
    }
    if (files['manifest.json'].byteLength > MAX_MANIFEST_BYTES) {
      throw invalidPackage('manifest.json 过大。');
    }
    let manifest;
    try {
      manifest = JSON.parse(strFromU8(files['manifest.json']));
    } catch (error) {
      throw invalidPackage(`manifest.json 不是合法 JSON（${messageOf(error)}）。`);
    }
    if (!isPlainObject(manifest) || manifest.format !== BACKUP_FORMAT || manifest.version !== BACKUP_FORMAT_VERSION) {
      throw invalidPackage('manifest 的格式或版本不受支持。');
    }
    if (typeof manifest.createdAt !== 'string' || Number.isNaN(Date.parse(manifest.createdAt))) {
      throw invalidPackage('manifest.createdAt 非法。');
    }
    if (!Array.isArray(manifest.databases) || manifest.databases.length < 1 || manifest.databases.length > MAX_DATABASES) {
      throw invalidPackage('manifest.databases 非法。');
    }
    let coreCount = 0;
    const paths = new Set();
    const identities = new Set();
    for (const item of manifest.databases) {
      if (!isPlainObject(item)) throw invalidPackage('manifest 数据库条目不合法。');
      if (!['core', 'module', 'orphan'].includes(item.kind)) throw invalidPackage('manifest kind 非法。');
      if (typeof item.id !== 'string' || typeof item.path !== 'string' || !SHA256.test(item.sha256 ?? '')) {
        throw invalidPackage('manifest 数据库标识或校验和非法。');
      }
      if (!Number.isSafeInteger(item.sizeBytes) || item.sizeBytes < 0 || item.sizeBytes > this.maxUncompressedBytes) {
        throw invalidPackage('manifest 数据库大小非法。');
      }
      if (item.integrity !== 'ok') throw invalidPackage('manifest 缺少 integrity=ok。');
      let expectedPath;
      if (item.kind === 'core') {
        coreCount += 1;
        if (item.id !== 'core' || item.path !== 'core.db') throw invalidPackage('manifest 内核数据库条目不合法。');
        expectedPath = 'core.db';
      } else if (item.kind === 'module') {
        if (!MODULE_ID_PATTERN.test(item.id)) throw invalidPackage('manifest 模块 id 非法。');
        expectedPath = `modules/${item.id}.db`;
        if (item.path !== expectedPath) throw invalidPackage('manifest 模块数据路径非法。');
      } else {
        if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(item.id)) throw invalidPackage('manifest orphan id 非法。');
        expectedPath = `orphan/${item.id}.db`;
        if (item.path !== expectedPath) throw invalidPackage('manifest orphan 路径非法。');
      }
      const identity = `${item.kind}:${item.id}`;
      if (paths.has(item.path) || identities.has(identity)) throw invalidPackage('manifest 数据库条目重复。');
      paths.add(item.path);
      identities.add(identity);
      const data = files[item.path];
      if (!(data instanceof Uint8Array)) throw invalidPackage(`缺少数据文件 ${item.path}。`);
      if (data.byteLength !== item.sizeBytes) throw invalidPackage(`${item.path} 的长度与 manifest 不一致。`);
      if (digest(data) !== item.sha256) {
        throw new AppError(422, 'RESTORE_CHECKSUM_MISMATCH', `备份文件 ${item.path} 的 SHA-256 校验失败，未修改现有数据。`);
      }
    }
    if (coreCount !== 1) throw invalidPackage('备份必须且只能包含一个 core.db。');
    if (paths.size !== manifest.databases.length || seen.size !== paths.size + 1) {
      throw invalidPackage('归档条目与 manifest 不一致。');
    }

    const extracted = path.join(workDir, 'extracted');
    fs.mkdirSync(extracted, { recursive: true, mode: 0o700 });
    for (const item of manifest.databases) {
      const target = path.join(extracted, ...item.path.split('/'));
      const resolved = path.resolve(target);
      if (!resolved.startsWith(`${path.resolve(extracted)}${path.sep}`)) throw invalidPackage('数据路径越界。');
      fs.mkdirSync(path.dirname(resolved), { recursive: true, mode: 0o700 });
      fs.writeFileSync(resolved, files[item.path], { flag: 'wx', mode: 0o600 });
    }

    for (const item of manifest.databases) {
      const filePath = path.join(extracted, ...item.path.split('/'));
      if (item.kind === 'core') {
        let db;
        try {
          db = new DatabaseSync(filePath, { readOnly: true });
          const integrity = db.prepare('PRAGMA integrity_check').get()?.integrity_check ?? null;
          if (integrity !== 'ok') {
            throw new AppError(422, 'RESTORE_INTEGRITY_FAILED', `core.db 的 integrity_check 未返回 ok：${String(integrity)}`);
          }
          const versions = db.prepare('SELECT version FROM schema_version ORDER BY version').all().map((row) => row.version);
          const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));
          if (!versions.includes(1) || versions.some((version) => !this.supportedCoreVersions.has(version))) {
            throw new AppError(422, 'RESTORE_INCOMPATIBLE', '备份的内核 schema 版本不受当前 Cadence 支持。');
          }
          if (!tables.has('users') || !tables.has('sessions')) {
            throw invalidPackage('core.db 缺少账号或会话表。');
          }
        } catch (error) {
          if (error instanceof AppError) throw error;
          throw new AppError(422, 'RESTORE_INTEGRITY_FAILED', `core.db 无法通过完整性检查：${messageOf(error)}`);
        } finally {
          try { db?.close(); } catch { /* already closed on error */ }
        }
      } else {
        let integrity;
        try {
          integrity = this._sqliteIntegrity(filePath);
        } catch (error) {
          throw new AppError(422, 'RESTORE_INTEGRITY_FAILED', `${item.path} 无法通过完整性检查：${messageOf(error)}`);
        }
        if (integrity !== 'ok') {
          throw new AppError(422, 'RESTORE_INTEGRITY_FAILED', `${item.path} 的 integrity_check 未返回 ok：${String(integrity)}`);
        }
      }
    }
    return { manifest, extracted };
  }

  _revokeRestoredSessions(corePath) {
    const db = new DatabaseSync(corePath);
    try {
      db.exec('PRAGMA busy_timeout = 5000;');
      db.prepare('UPDATE sessions SET revoked_at = ? WHERE revoked_at IS NULL')
        .run(new Date(this.now()).toISOString());
      // Keep the staged file self-contained; reopening through the kernel will
      // enable WAL again on the replacement generation.
      db.exec('PRAGMA journal_mode = DELETE;');
    } finally {
      db.close();
    }
    for (const suffix of SQLITE_SIDECARS) fs.rmSync(`${corePath}${suffix}`, { force: true });
  }

  _prepareInstall(workDir, extracted, manifest) {
    const installDir = path.join(workDir, 'install');
    fs.mkdirSync(installDir, { recursive: true, mode: 0o700 });
    const modulesRoot = path.join(this.dataDir, 'modules');
    const installed = new Set();
    if (fs.existsSync(modulesRoot)) {
      for (const entry of fs.readdirSync(modulesRoot, { withFileTypes: true })) {
        if (entry.isDirectory()) installed.add(entry.name);
      }
    }
    const orphans = new Set();
    for (const item of manifest.databases) {
      if (item.kind === 'orphan') orphans.add(item.id);
    }
    const moves = [{ from: 'core.db', to: 'core.db' }];
    const orphaned = [];
    for (const item of manifest.databases) {
      if (item.kind !== 'module') continue;
      if (installed.has(item.id)) {
        moves.push({ from: item.path, to: item.path });
        continue;
      }
      let orphanId = item.id;
      if (orphans.has(orphanId)) orphanId = `${item.id}-${crypto.randomBytes(4).toString('hex')}`;
      orphans.add(orphanId);
      const relative = `orphan/${orphanId}.db`;
      moves.push({ from: item.path, to: relative });
      orphaned.push({ moduleId: item.id, originalDataFile: item.path, orphanedTo: relative });
    }
    for (const item of manifest.databases) {
      if (item.kind === 'orphan') moves.push({ from: item.path, to: item.path });
    }
    for (const move of moves) {
      const source = path.join(extracted, ...move.from.split('/'));
      const target = path.join(installDir, ...move.to.split('/'));
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
      fs.renameSync(source, target);
    }
    return { installDir, files: moves.map((move) => move.to), orphaned };
  }

  _existingManagedFiles() {
    const result = [];
    for (const name of ['core.db', 'core.db-wal', 'core.db-shm', 'core.db-journal']) {
      if (fs.existsSync(path.join(this.dataDir, name))) result.push(name);
    }
    for (const directory of ['modules', 'orphan']) {
      const root = path.join(this.dataDir, directory);
      if (!fs.existsSync(root)) continue;
      for (const entry of fs.readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (entry.isFile() && MANAGED_FILE.test(entry.name)) result.push(`${directory}/${entry.name}`);
      }
    }
    return result;
  }

  _applyReplacement(plan, workDir) {
    const rollbackDir = path.join(workDir, 'rollback');
    fs.mkdirSync(rollbackDir, { recursive: true, mode: 0o700 });
    const journal = { rollbackDir, moved: [], installed: [] };
    try {
      for (const relative of this._existingManagedFiles()) {
        const source = path.join(this.dataDir, ...relative.split('/'));
        const target = path.join(rollbackDir, ...relative.split('/'));
        fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
        fs.renameSync(source, target);
        journal.moved.push(relative);
      }
      for (const relative of plan.files) {
        const source = path.join(plan.installDir, ...relative.split('/'));
        const target = path.join(this.dataDir, ...relative.split('/'));
        fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
        fs.renameSync(source, target);
        journal.installed.push(relative);
        if (typeof this.hooks.afterInstall === 'function') this.hooks.afterInstall(relative, journal.installed.length);
      }
      return journal;
    } catch (error) {
      const problems = this._rollbackApplied(journal);
      if (problems.length > 0) {
        const failure = new AppError(500, 'RESTORE_ROLLBACK_FAILED', `恢复替换失败且回滚未完整完成：${problems.join('；')}`);
        failure.rollbackFailed = true;
        throw failure;
      }
      error.rollbackSucceeded = true;
      throw error;
    }
  }

  _rollbackApplied(journal) {
    const problems = [];
    for (const relative of [...journal.installed].reverse()) {
      const target = path.join(this.dataDir, ...relative.split('/'));
      for (const suffix of ['', ...SQLITE_SIDECARS]) {
        try { fs.rmSync(`${target}${suffix}`, { force: true }); } catch (error) {
          problems.push(`移除替换文件 ${relative}${suffix} 失败：${messageOf(error)}`);
        }
      }
    }
    for (const relative of [...journal.moved].reverse()) {
      const backup = path.join(journal.rollbackDir, ...relative.split('/'));
      const target = path.join(this.dataDir, ...relative.split('/'));
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
        fs.renameSync(backup, target);
      } catch (error) {
        problems.push(`归还原文件 ${relative} 失败：${messageOf(error)}`);
      }
    }
    return problems;
  }

  async restoreArchive(bytes) {
    return this._withMaintenance(() => this._restoreArchive(bytes));
  }

  async _restoreArchive(bytes) {
    fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    const workDir = fs.mkdtempSync(path.join(this.dataDir, '.cadence-restore-'));
    let closed = false;
    let applied = null;
    let preRestoreBackup = null;
    let orphaned = [];
    let preserveWorkDir = false;
    try {
      let shutdownProblems;
      try {
        shutdownProblems = await this.closeDatabases();
        closed = true;
      } catch (error) {
        closed = true;
        throw new AppError(500, 'RESTORE_CLOSE_FAILED', `关闭数据库连接失败，未替换数据：${messageOf(error)}`);
      }
      if (Array.isArray(shutdownProblems) && shutdownProblems.length > 0) {
        throw new AppError(500, 'RESTORE_CLOSE_FAILED', `模块关闭报告异常，未替换数据：${shutdownProblems.join('；')}`);
      }

      const validated = this._unpackAndValidate(bytes, workDir);
      if (typeof this.hooks.afterValidation === 'function') this.hooks.afterValidation();
      preRestoreBackup = await this._createArchive('pre-restore');
      if (typeof this.hooks.afterPreBackup === 'function') this.hooks.afterPreBackup(preRestoreBackup);

      const corePath = path.join(validated.extracted, 'core.db');
      this._revokeRestoredSessions(corePath);
      const plan = this._prepareInstall(workDir, validated.extracted, validated.manifest);
      orphaned = plan.orphaned;
      applied = this._applyReplacement(plan, workDir);
      if (typeof this.hooks.afterReplace === 'function') this.hooks.afterReplace();

      try {
        await this.reopenDatabases();
        closed = false;
      } catch (reopenError) {
        const rollbackProblems = this._rollbackApplied(applied);
        applied = null;
        if (rollbackProblems.length > 0) {
          const failure = new AppError(500, 'RESTORE_ROLLBACK_FAILED', `重新打开失败且回滚未完整完成：${rollbackProblems.join('；')}`);
          failure.rollbackFailed = true;
          throw failure;
        }
        try {
          await this.reopenDatabases();
          closed = false;
        } catch (secondError) {
          const failure = new AppError(500, 'RESTORE_ROLLBACK_FAILED', `恢复失败后已还原文件，但重新打开原数据失败：${messageOf(secondError)}`);
          failure.rollbackFailed = true;
          throw failure;
        }
        throw new AppError(500, 'RESTORE_FAILED', `恢复后的数据库无法重新打开，已回滚到操作前数据：${messageOf(reopenError)}`);
      }
      return {
        restored: true,
        reloginRequired: true,
        preRestoreBackup: {
          id: preRestoreBackup.id,
          filename: preRestoreBackup.filename,
          createdAt: preRestoreBackup.createdAt,
          sha256: preRestoreBackup.sha256,
        },
        orphaned,
      };
    } catch (error) {
      if (closed) {
        if (error && error.rollbackFailed) {
          preserveWorkDir = true;
          throw error;
        }
        try {
          await this.reopenDatabases();
          closed = false;
        } catch (reopenError) {
          preserveWorkDir = true;
          const failure = new AppError(500, 'RESTORE_ROLLBACK_FAILED', `恢复失败后无法重新打开原数据：${messageOf(reopenError)}`);
          failure.rollbackFailed = true;
          throw failure;
        }
      }
      if (error instanceof AppError) throw error;
      throw new AppError(500, 'RESTORE_FAILED', `恢复失败，现有数据已保持或回滚：${messageOf(error)}`);
    } finally {
      // If rollback itself failed, retain the rollback directory and pre-restore
      // backup as the operator's recovery evidence instead of deleting them.
      if (!preserveWorkDir) {
        try { fs.rmSync(workDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 30 }); } catch { /* best effort */ }
      }
    }
  }
}
