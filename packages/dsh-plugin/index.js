// Bump this revision together with the kernel's internal cache key when
// changing the linked runtime during a live DSH session.
import { startCadenceHost } from '../kernel/src/dsh-entry.js?runtime=0.3.4';

const DSH_DESKTOP_ORIGIN = 'dsh-app://app';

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

  const runtime = await startCadenceHost({
    dataDir: typeof config.dataDir === 'string' && config.dataDir.length > 0
      ? config.dataDir
      : undefined,
    port: Number.isInteger(config.port) ? config.port : undefined,
    allowedOrigins,
    logger: false,
    printSetupCredential: false,
  });

  ctx.effect(() => () => runtime.close());
}
