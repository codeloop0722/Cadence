// The DSH host loads this workspace package through a linked profile entry.
// Keep a distinct module URL for runtime revisions so DSH's hot reload does not
// reuse a previously evaluated kernel module from Node's ESM cache.
export { startCadenceHost } from './host.js?runtime=0.3.6';
