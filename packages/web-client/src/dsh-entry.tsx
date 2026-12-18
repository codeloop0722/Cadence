import * as React from 'react';
import { CadenceApp } from './App';
import { injectStyles } from './styles';

const DEFAULT_API_BASE = 'http://127.0.0.1:4318';
const listeners = new Set<() => void>();
let panelOpen = false;

function setPanelOpen(next: boolean) {
  if (panelOpen === next) return;
  panelOpen = next;
  for (const listener of listeners) listener();
}

function subscribePanel(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function usePanelOpen(): boolean {
  return React.useSyncExternalStore(subscribePanel, () => panelOpen, () => false);
}

function apiBase(): string {
  const configured = (globalThis as { __CADENCE_API_BASE__?: unknown }).__CADENCE_API_BASE__;
  return typeof configured === 'string' && /^https?:\/\//.test(configured) ? configured : DEFAULT_API_BASE;
}

function Launcher(props: { wide?: boolean }) {
  const wide = props.wide !== false;
  return (
    <button
      type="button"
      className={`cadence-dsh-launcher${wide ? '' : ' is-rail'}`}
      aria-label="打开 Cadence"
      title="Cadence"
      onClick={() => setPanelOpen(true)}
    >
      <span className="cadence-dsh-launcher-mark" aria-hidden="true">C</span>
      {wide && <span>Cadence</span>}
    </button>
  );
}

function Overlay() {
  const open = usePanelOpen();

  React.useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPanelOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="cadence-dsh-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setPanelOpen(false);
      }}
    >
      <div className="cadence-dsh-panel" role="dialog" aria-modal="true" aria-label="Cadence">
        <CadenceApp apiBase={apiBase()} embedded onRequestClose={() => setPanelOpen(false)} />
      </div>
    </div>
  );
}

interface SlotClient {
  slots: {
    inject(name: string, callback: () => void): void;
    register(meta: { name: string; id: string; order: number; label: string }, component: React.ComponentType<never>): void;
  };
  effect(callback: () => () => void): void;
}

/** Compiled inside DSH ModuleLoader's factory(require). */
export default function createPlugin() {
  return {
    inject: ['slots'],
    apply(ctx: SlotClient) {
      ctx.effect(() => injectStyles());
      ctx.slots.inject('sidebar.footer.action', () => {
        ctx.slots.register(
          { name: 'sidebar.footer.action', id: 'cadence.launcher', order: 30, label: 'Cadence' },
          Launcher as React.ComponentType<never>,
        );
      });
      ctx.slots.inject('shell.overlay', () => {
        ctx.slots.register(
          { name: 'shell.overlay', id: 'cadence.panel', order: 80, label: 'Cadence' },
          Overlay as React.ComponentType<never>,
        );
      });
    },
  };
}
