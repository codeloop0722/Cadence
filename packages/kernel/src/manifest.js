import fs from 'node:fs';
import path from 'node:path';

export const KERNEL_CORE_VERSION = '1.0.0';
export const MODULE_ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
export const GLOBAL_SLOTS = Object.freeze(['nav.primary', 'dashboard.widget']);
export const SLOT_WHITELIST_TEXT =
  'nav.primary、page.<moduleId>、settings.section.<moduleId>、dashboard.widget';

const REQUIRED_FIELDS = [
  'id',
  'name',
  'version',
  'core',
  'apiPrefix',
  'dataFile',
  'migrations',
  'server',
  'client',
  'uiSlots',
  'permissions',
  'provides',
  'consumes',
];
const SEMVER =
  /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;
const ENTRY_FILE = 'server/index.js';
const CLIENT_FILE = 'client/index.js';
const MIGRATION_FILE = /^(\d{3})_[a-z0-9_]+\.sql$/;
const SERVICE_NAME = /^[a-z][a-z0-9._-]{0,63}$/;
const PERMISSION_NAME = /^[a-z][a-z0-9._:-]{0,63}$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseVersion(value) {
  if (typeof value !== 'string') return null;
  const m = SEMVER.exec(value);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function isFile(candidate) {
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function compareVersion(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

function upperBound(version, level) {
  const next = [...version];
  next[level] += 1;
  for (let i = level + 1; i < 3; i++) next[i] = 0;
  return next;
}

/**
 * Supports the semver forms useful for a module's core declaration:
 * exact/partial/x-ranges, ^, ~, >, >=, <, <=, whitespace-AND, ||-OR.
 * The kernel's own version is release semver, so prerelease precedence is not
 * needed when comparing it against a range.
 */
export function checkCoreRange(range, kernelVersion = KERNEL_CORE_VERSION) {
  if (typeof range !== 'string' || !range.trim() || range.length > 200) {
    return { valid: false, matches: false };
  }
  const kernel = parseVersion(kernelVersion);
  if (!kernel) throw new Error(`Invalid kernel semver: ${kernelVersion}`);
  const alternatives = range.split('||');
  if (alternatives.some((part) => !part.trim())) {
    return { valid: false, matches: false };
  }
  let anyMatch = false;
  for (const alternative of alternatives) {
    const tokens = alternative.trim().split(/\s+/);
    let matches = true;
    for (const token of tokens) {
      const m = /^(\^|~|>=|<=|>|<|=)?(.+)$/.exec(token);
      if (!m) return { valid: false, matches: false };
      const operator = m[1] ?? '';
      const raw = m[2];
      if (raw === '*' || raw.toLowerCase() === 'x') continue;
      const parts = raw.split('.');
      if (parts.length > 3) return { valid: false, matches: false };
      const numbers = [];
      let wildcardAt = -1;
      for (let i = 0; i < parts.length; i++) {
        if (parts[i] === '*' || parts[i].toLowerCase() === 'x') {
          wildcardAt = i;
          for (let j = i + 1; j < parts.length; j++) {
            if (parts[j] !== '*' && parts[j].toLowerCase() !== 'x') {
              return { valid: false, matches: false };
            }
          }
          break;
        }
        if (!/^\d+$/.test(parts[i])) return { valid: false, matches: false };
        numbers.push(Number(parts[i]));
      }
      if (wildcardAt !== -1 && operator !== '' && operator !== '=') {
        return { valid: false, matches: false };
      }
      while (numbers.length < 3) numbers.push(0);
      const lower = [...numbers];
      let test;
      if (operator === '^') {
        const level = lower[0] > 0 ? 0 : lower[1] > 0 ? 1 : 2;
        const upper = upperBound(lower, level);
        test =
          compareVersion(kernel, lower) >= 0 &&
          compareVersion(kernel, upper) < 0;
      } else if (operator === '~') {
        const specified = wildcardAt === -1 ? parts.length : Math.max(1, wildcardAt);
        const level = specified === 1 ? 0 : 1;
        const upper = upperBound(lower, level);
        test =
          compareVersion(kernel, lower) >= 0 &&
          compareVersion(kernel, upper) < 0;
      } else if (operator === '>=') {
        test = compareVersion(kernel, lower) >= 0;
      } else if (operator === '>') {
        test = compareVersion(kernel, lower) > 0;
      } else if (operator === '<=') {
        test = compareVersion(kernel, lower) <= 0;
      } else if (operator === '<') {
        test = compareVersion(kernel, lower) < 0;
      } else if (wildcardAt !== -1 || parts.length < 3) {
        // A partial version is an x-range: 1 and 1.2 mean >=1.0.0 <2.0.0,
        // and >=1.2.0 <1.3.0 respectively.
        const level = wildcardAt !== -1 ? wildcardAt - 1 : parts.length - 1;
        const upper = upperBound(lower, level);
        test =
          compareVersion(kernel, lower) >= 0 &&
          compareVersion(kernel, upper) < 0;
      } else {
        test = compareVersion(kernel, lower) === 0;
      }
      if (!test) {
        matches = false;
        break;
      }
    }
    if (matches) anyMatch = true;
  }
  return { valid: true, matches: anyMatch };
}

export function isSlotAllowedForModule(slot, moduleId) {
  return (
    typeof slot === 'string' &&
    (GLOBAL_SLOTS.includes(slot) ||
      slot === `page.${moduleId}` ||
      slot === `settings.section.${moduleId}`)
  );
}

function validateStringArray(man, field, pattern, label, add) {
  if (!Array.isArray(man[field])) {
    add('MANIFEST_FIELD_TYPE', `${field} 必须是字符串数组。`);
    return;
  }
  if (man[field].length > 64) {
    add('MANIFEST_FIELD_TYPE', `${field} 最多 64 项。`);
  }
  const seen = new Set();
  for (const value of man[field]) {
    if (typeof value !== 'string' || !value.trim()) {
      add('MANIFEST_FIELD_TYPE', `${field} 的每一项都必须是非空字符串。`);
      continue;
    }
    if (!pattern.test(value)) {
      add('MANIFEST_FIELD_INVALID', `${field} 含非法${label}：${value}`);
    }
    if (seen.has(value)) {
      add('MANIFEST_FIELD_INVALID', `${field} 不允许重复项：${value}`);
    }
    seen.add(value);
  }
}

/**
 * Pure manifest + filesystem contract check. Never imports module code.
 * Returns { ok, errors: [{ code, message }] }.
 */
export function validateManifest(
  manifest,
  { modulesRoot, moduleId, coreVersion = KERNEL_CORE_VERSION },
) {
  const errors = [];
  const add = (code, message) => errors.push({ code, message });
  if (!isPlainObject(manifest)) {
    return {
      ok: false,
      errors: [{ code: 'MANIFEST_INVALID', message: 'manifest.json 必须是 JSON 对象。' }],
    };
  }
  for (const field of REQUIRED_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(manifest, field)) {
      add('MANIFEST_FIELD_MISSING', `缺少必填字段：${field}`);
    }
  }

  if (typeof manifest.id !== 'string' || !MODULE_ID_PATTERN.test(manifest.id)) {
    add(
      'MANIFEST_FIELD_INVALID',
      'id 必须是小写字母开头的 1–32 位小写字母、数字或连字符。',
    );
  } else if (manifest.id !== moduleId) {
    add('MODULE_ID_MISMATCH', `manifest.id (${manifest.id}) 必须等于目录名 (${moduleId})。`);
  }

  if (
    typeof manifest.name !== 'string' ||
    manifest.name.trim().length < 1 ||
    manifest.name.trim().length > 80 ||
    /[\u0000-\u001f\u007f]/.test(manifest.name)
  ) {
    add('MANIFEST_FIELD_INVALID', 'name 必须是 1–80 个字符的显示名称。');
  }
  if (!parseVersion(manifest.version)) {
    add('MANIFEST_FIELD_INVALID', 'version 必须是 semver，例如 1.0.0。');
  }

  const coreCheck = checkCoreRange(manifest.core, coreVersion);
  if (!coreCheck.valid) {
    add('INVALID_CORE_RANGE', 'core 必须是合法 semver 范围，例如 ^1.0.0。');
  } else if (!coreCheck.matches) {
    add(
      'INCOMPATIBLE_CORE',
      `core ${manifest.core} 与本机内核 ${coreVersion} 不兼容。`,
    );
  }

  const apiPrefix =
    typeof manifest.id === 'string' ? `/api/v1/m/${manifest.id}` : null;
  if (apiPrefix === null || manifest.apiPrefix !== apiPrefix) {
    add('MANIFEST_FIELD_INVALID', `apiPrefix 必须精确等于 /api/v1/m/<id>。`);
  }
  const expectedDataFile =
    typeof manifest.id === 'string' ? `modules/${manifest.id}.db` : null;
  if (expectedDataFile === null || manifest.dataFile !== expectedDataFile) {
    add(
      'MANIFEST_FIELD_INVALID',
      'dataFile 必须精确等于 modules/<id>.db（禁止绝对路径、..、子目录及重叠路径）。',
    );
  }

  if (!isPlainObject(manifest) || typeof moduleId !== 'string') {
    return { ok: false, errors };
  }
  const moduleDirectory = path.join(modulesRoot, moduleId);
  for (const [field, relative] of [
    ['server', ENTRY_FILE],
    ['client', CLIENT_FILE],
  ]) {
    if (manifest[field] !== relative) {
      add('MANIFEST_FIELD_INVALID', `${field} 必须精确等于 ${relative}。`);
    } else if (!isFile(path.join(moduleDirectory, relative))) {
      add('MODULE_ENTRY_MISSING', `声明的 ${field} 入口不存在：${relative}`);
    }
  }

  if (!Array.isArray(manifest.migrations) || manifest.migrations.length === 0) {
    add('MANIFEST_FIELD_INVALID', 'migrations 必须是非空文件名数组。');
  } else {
    let previous = 0;
    const listed = new Set();
    for (const filename of manifest.migrations) {
      if (typeof filename !== 'string' || !MIGRATION_FILE.test(filename)) {
        add(
          'MANIFEST_FIELD_INVALID',
          `迁移文件名非法：${String(filename)}（需 NNN_<name>.sql）。`,
        );
        continue;
      }
      const number = Number(filename.slice(0, 3));
      if (number !== previous + 1) {
        add(
          'MANIFEST_FIELD_INVALID',
          'migrations 必须按 001_、002_… 连续递增排列，不可跳号或乱序。',
        );
      }
      if (listed.has(filename)) {
        add('MANIFEST_FIELD_INVALID', `migrations 不允许重复：${filename}`);
      }
      listed.add(filename);
      previous = number;
      if (!isFile(path.join(moduleDirectory, 'migrations', filename))) {
        add('MODULE_MIGRATION_MISSING', `声明的迁移文件不存在：${filename}`);
      }
    }
    let actual = [];
    try {
      actual = fs
        .readdirSync(path.join(moduleDirectory, 'migrations'), { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
        .map((entry) => entry.name);
    } catch {
      // Missing migration directory is already reported by the per-file check.
    }
    for (const filename of actual) {
      if (!listed.has(filename)) {
        add(
          'UNLISTED_MODULE_MIGRATION',
          `migrations/ 中存在 manifest 未声明的文件：${filename}`,
        );
      }
    }
  }

  if (!Array.isArray(manifest.uiSlots)) {
    add('MANIFEST_FIELD_TYPE', 'uiSlots 必须是字符串数组。');
  } else {
    const seen = new Set();
    for (const slot of manifest.uiSlots) {
      if (!isSlotAllowedForModule(slot, manifest.id)) {
        add(
          'SLOT_NOT_ALLOWED',
          `uiSlots 含白名单之外的 slot：${String(slot)}（允许：${SLOT_WHITELIST_TEXT}）。`,
        );
      }
      if (seen.has(slot)) add('MANIFEST_FIELD_INVALID', `uiSlots 不允许重复：${slot}`);
      seen.add(slot);
    }
  }
  validateStringArray(manifest, 'permissions', PERMISSION_NAME, '权限名', add);
  validateStringArray(manifest, 'provides', SERVICE_NAME, '服务名', add);
  validateStringArray(manifest, 'consumes', SERVICE_NAME, '服务名', add);
  if (Array.isArray(manifest.provides) && Array.isArray(manifest.consumes)) {
    const provided = new Set(manifest.provides);
    for (const service of manifest.consumes) {
      if (provided.has(service)) {
        add(
          'MANIFEST_FIELD_INVALID',
          `provides 与 consumes 不应同时声明同一服务：${service}`,
        );
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function formatProblems(errors) {
  return errors.map((item) => `${item.code}: ${item.message}`).join('；');
}

export function coreCompatibility(manifest, coreVersion = KERNEL_CORE_VERSION) {
  const check = checkCoreRange(manifest.core, coreVersion);
  if (!check.valid) return { compatible: false, code: 'INVALID_CORE_RANGE', message: 'core 范围非法。' };
  if (!check.matches) {
    return {
      compatible: false,
      code: 'INCOMPATIBLE_CORE',
      message: `core ${manifest.core} 与内核 ${coreVersion} 不兼容。`,
    };
  }
  return { compatible: true };
}
