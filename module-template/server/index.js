import crypto from 'node:crypto';

/**
 * Cadence module server contract:
 *  - only use ctx.db (this module's database), ctx.router, ctx.services,
 *    ctx.config, ctx.logger and ctx.onDispose
 *  - routes are relative to manifest.apiPrefix
 *  - return a dispose function and/or register cleanup with ctx.onDispose
 *  - never cache another module's service across requests; call ctx.services.get
 */
export function register(ctx) {
  const { db, router, services, config, logger, onDispose } = ctx;
  const timers = new Set();
  let disposed = false;
  const list = db.prepare(
    'SELECT id, body, created_at FROM example_notes WHERE user_id = ? ORDER BY created_at DESC',
  );
  const insert = db.prepare(
    'INSERT INTO example_notes (id, user_id, body, created_at) VALUES (?, ?, ?, ?)',
  );

  const noteService = {
    list(userId) {
      return list.all(userId);
    },
    add(userId, body) {
      const note = {
        id: crypto.randomUUID(),
        body,
        createdAt: new Date().toISOString(),
      };
      insert.run(note.id, userId, note.body, note.createdAt);
      return note;
    },
  };
  services.provide('example.notes', noteService);

  router.get('/notes', async (request) => ({
    notes: noteService.list(request.cadence.user.id).map((row) => ({
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
    })),
  }));

  router.post('/notes', async (request, reply) => {
    const body = request.body?.body;
    if (typeof body !== 'string' || !body.trim()) {
      return reply.code(400).send({
        error: { code: 'NOTE_BODY_REQUIRED', message: '请填写示例内容。' },
      });
    }
    const note = noteService.add(request.cadence.user.id, body.trim());
    return reply.code(201).send({ note });
  });

  onDispose(() => {
    logger.debug('示例模块的 onDispose 已运行。');
  });

  // Replace this with cleanup for real resources created by your module.
  return () => {
    if (disposed) return;
    disposed = true;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  };
}
