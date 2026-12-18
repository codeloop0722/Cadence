/**
 * Cadence module client contract:
 *  - register only slots declared in manifest.uiSlots
 *  - descriptors contain presentation metadata, never database access
 *  - cleanup any listener/observer you create with ctx.onDispose or a dispose
 *    function returned from register()
 */
export function register(ctx) {
  const controller = new AbortController();
  ctx.slot.register('nav.primary', {
    id: 'example.nav',
    label: '示例',
    title: '示例模块',
    description: '一个可复制、可卸载的模块脚手架入口。',
    order: 1000,
  });
  ctx.slot.register('page.example', {
    id: 'example.page',
    label: '示例模块',
    title: '示例模块',
    description: '只展示注册信息的占位页面；替换为你的业务界面。',
    order: 1000,
  });
  ctx.slot.register('settings.section.example', {
    id: 'example.settings',
    label: '示例模块',
    title: '示例模块设置',
    description: '模块自己的设置分区占位。',
    order: 1000,
  });
  ctx.slot.register('dashboard.widget', {
    id: 'example.widget',
    label: '示例模块',
    title: '示例模块卡片',
    description: '仪表盘扩展点占位。',
    order: 1000,
  });
  ctx.onDispose(() => controller.abort());
  return () => controller.abort();
}
