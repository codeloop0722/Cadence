/**
 * Cadence reflection client contribution. The host loader calls register(ctx)
 * to publish slot metadata; the browser workspace lives beside this file and is
 * bundled by the Cadence client. All business reads and writes go through the
 * authenticated module API.
 */
export function register(ctx) {
  const controller = new AbortController();
  ctx.slot.register('nav.primary', {
    id: 'reflection.nav',
    label: '耳语',
    title: '耳语记录',
    description: '自己写下此刻的耳语，保留原文，按自己定义的维度回看。',
    order: 100,
  });
  ctx.slot.register('page.reflection', {
    id: 'reflection.page',
    label: '耳语记录',
    title: '耳语记录',
    description: '写下你自己想留下的内容；不替你规划，也不替你下结论。',
    order: 100,
  });
  ctx.onDispose(() => controller.abort());
  return () => controller.abort();
}
