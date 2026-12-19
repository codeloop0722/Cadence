import * as React from 'react';
import { CadenceApp } from './App';
import { injectStyles } from './styles';

const DEFAULT_API_BASE = 'http://127.0.0.1:4318';

function apiBase(): string {
  const configured = (globalThis as { __CADENCE_API_BASE__?: unknown }).__CADENCE_API_BASE__;
  return typeof configured === 'string' && /^https?:\/\//.test(configured) ? configured : DEFAULT_API_BASE;
}

function CadenceGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M16.2 7.7a6.2 6.2 0 1 0 .05 8.6" />
      <path d="M13.1 9.6a2.7 2.7 0 1 0 .03 4.8" opacity=".55" />
    </svg>
  );
}

function PanelIcon(props: { size?: number }) {
  return <CadenceGlyph size={props.size ?? 18} />;
}

function CadencePanel() {
  return (
    <div className="cadence-embedded-host">
      <CadenceApp apiBase={apiBase()} embedded />
    </div>
  );
}

interface SlotClient {
  slots: {
    inject(name: string, callback: () => void): void;
    register(
      meta: { name: string; key?: string; id?: string; order?: number; label?: string },
      component: React.ComponentType<never>,
    ): void | (() => void);
  };
  effect(callback: () => () => void): void;
  inject?(services: string[], callback: (scoped: { layout: LayoutHandle }) => void): void;
}

interface LayoutHandle {
  panelInfo: { getSnapshot(): { activePanelId: string | null } };
  selectPanel(panelId: string | null): void;
}

/** Compiled inside DSH ModuleLoader's factory(require). */
export default function createPlugin() {
  return {
    inject: ['slots'],
    apply(ctx: SlotClient) {
      ctx.effect(() => injectStyles());
      let layout: LayoutHandle | undefined;
      let unregisterSlots: (() => void) | undefined;
      ctx.inject?.(['layout'], (scoped) => {
        layout = scoped.layout;
      });
      ctx.effect(() => () => {
        if (layout?.panelInfo.getSnapshot().activePanelId === 'cadence') layout.selectPanel(null);
        unregisterSlots?.();
      });
      ctx.slots.inject('sidebar.panellist', () => {
        const offPanel = ctx.slots.register(
          { name: 'main', key: 'cadence', label: 'Cadence' },
          CadencePanel as React.ComponentType<never>,
        );
        const offRow = ctx.slots.register(
          { name: 'sidebar.panellist', id: 'cadence', order: 30, label: 'Cadence' },
          PanelIcon as React.ComponentType<never>,
        );
        unregisterSlots = () => {
          if (typeof offPanel === 'function') offPanel();
          if (typeof offRow === 'function') offRow();
        };
      });
    },
  };
}
