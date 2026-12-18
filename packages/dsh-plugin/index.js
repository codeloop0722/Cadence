// Bump this revision together with the kernel's internal cache key when
// changing the linked runtime during a live DSH session.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startCadenceHost } from '../kernel/src/dsh-entry.js?runtime=0.3.6';

const DSH_DESKTOP_ORIGIN = 'dsh-app://app';
const BUILT_IN_MODULES = ['reflection'];

function resolveDataDir(configured) {
  const value = configured ?? process.env.CADENCE_DATA_DIR ?? path.join(os.homedir(), 'dsh-reflect-data');
  if (value === '~') return os.homedir();
  if (value.startsWith('~/') || value.startsWith('~\\')) {
    return path.resolve(os.homedir(), value.slice(2));
  }
  return path.resolve(value);
}

function findBuiltinModuleSource(moduleId) {
  const packageRoot = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.join(packageRoot, 'modules', moduleId),
    path.resolve(packageRoot, '..', '..', 'modules', moduleId),
  ];
  return candidates.find((candidate) => fs.existsSync(path.join(candidate, 'manifest.json'))) ?? null;
}

function syncBuiltInModules(dataDir) {
  const modulesRoot = path.join(dataDir, 'modules');
  fs.mkdirSync(modulesRoot, { recursive: true, mode: 0o700 });
  for (const moduleId of BUILT_IN_MODULES) {
    const source = findBuiltinModuleSource(moduleId);
    if (!source) continue;
    const target = path.join(modulesRoot, moduleId);
    if (path.resolve(source) === path.resolve(target)) continue;
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    for (const entry of fs.readdirSync(source)) {
      fs.cpSync(path.join(source, entry), path.join(target, entry), { recursive: true, force: true });
    }
  }
}

async function enableBuiltInModules(runtime) {
  const catalog = await runtime.modules.discover();
  for (const moduleId of BUILT_IN_MODULES) {
    const entry = catalog.modules.find((module) => module.id === moduleId);
    if (entry?.state === 'discovered') {
      await runtime.modules.enable(moduleId);
    }
  }
}

/**
 * DSH host half. It owns a loopback-only Cadence server and nothing else:
 * account, data, and routes belong to Cadence's own kernel.
 */
export async function apply(ctx, config = {}) {
  const webServer = typeof ctx.get === 'function' ? ctx.get('webServer') : undefined;
  const dshOrigin = webServer && typeof webServer.getOrigin === 'function'
    ? webServer.getOrigin()
    : undefined;
  const allowedOrigins = [
    DSH_DESKTOP_ORIGIN,
    dshOrigin,
    ...(Array.isArray(config.allowedOrigins) ? config.allowedOrigins : []),
  ].filter((value) => typeof value === 'string' && value.length > 0);
  const configuredDataDir = typeof config.dataDir === 'string' && config.dataDir.length > 0
    ? config.dataDir
    : undefined;
  const dataDir = resolveDataDir(configuredDataDir);

  syncBuiltInModules(dataDir);

  const runtime = await startCadenceHost({
    dataDir,
    port: Number.isInteger(config.port) ? config.port : undefined,
    allowedOrigins,
    logger: false,
    printSetupCredential: false,
  });

  try {
    await enableBuiltInModules(runtime);
  } catch (error) {
    await runtime.close().catch(() => {});
    throw error;
  }

  ctx.effect(() => () => runtime.close());
}
