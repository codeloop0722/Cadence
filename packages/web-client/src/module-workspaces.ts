import type { ComponentType } from 'react';
import { ReflectionWorkspace } from '../../../modules/reflection/client/ReflectionWorkspace';

export interface ModuleWorkspaceProps {
  apiBase: string;
  token: string | null;
}

/**
 * Browser workspaces are owned by business modules. The fixed shell only
 * mounts one when that module has registered an active slot. There is no UI
 * for the three reserved module slots yet.
 */
const MODULE_WORKSPACES: Record<string, ComponentType<ModuleWorkspaceProps>> = {
  reflection: ReflectionWorkspace,
};

export function moduleWorkspaceFor(moduleId: string): ComponentType<ModuleWorkspaceProps> | null {
  return Object.prototype.hasOwnProperty.call(MODULE_WORKSPACES, moduleId)
    ? MODULE_WORKSPACES[moduleId]
    : null;
}
