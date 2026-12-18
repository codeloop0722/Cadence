import { AppError } from './errors.js';

const SLOT_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const RANK = { 'nav.primary': 0, 'dashboard.widget': 3 };

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function rankOf(slotName) {
  if (slotName in RANK) return RANK[slotName];
  if (slotName.startsWith('page.')) return 1;
  return 2;
}

/**
 * Registry of UI contribution descriptors. The kernel owns storage and
 * validation; the first client shell only ships the registry and renders the
 * extension points, not any module-specific UI.
 */
export class SlotRegistry {
  constructor() {
    this.entries = new Map();
  }

  /**
   * Validate one registration without publishing it. Entries become visible
   * only after the whole module (server + client) has registered successfully.
   */
  pending(moduleId, declaredSlots, slotName, descriptor) {
    if (!declaredSlots.includes(slotName)) {
      throw new AppError(
        400,
        'SLOT_NOT_ALLOWED',
        `slot ${String(slotName)} 未在 manifest.uiSlots 中声明，或在白名单之外。`,
      );
    }
    if (!isPlainObject(descriptor)) {
      throw new AppError(400, 'SLOT_DESCRIPTOR_INVALID', 'slot 注册需要描述对象。');
    }
    const fallbackId = `${moduleId}.${slotName.replace(/[^A-Za-z0-9_-]/g, '-')}`;
    const id = descriptor.id ?? fallbackId;
    if (typeof id !== 'string' || !SLOT_ID.test(id)) {
      throw new AppError(
        400,
        'SLOT_DESCRIPTOR_INVALID',
        'slot id 必须是 1–80 位字母、数字、点、下划线或连字符。',
      );
    }
    if (
      typeof descriptor.label !== 'string' ||
      !descriptor.label.trim() ||
      descriptor.label.trim().length > 80
    ) {
      throw new AppError(
        400,
        'SLOT_DESCRIPTOR_INVALID',
        'slot label 必须是 1–80 个字符的显示名称。',
      );
    }
    const title = descriptor.title ?? descriptor.label.trim();
    const description = descriptor.description ?? '';
    if (typeof title !== 'string' || title.length > 120) {
      throw new AppError(400, 'SLOT_DESCRIPTOR_INVALID', 'slot title 最长 120 个字符。');
    }
    if (typeof description !== 'string' || description.length > 500) {
      throw new AppError(
        400,
        'SLOT_DESCRIPTOR_INVALID',
        'slot description 最长 500 个字符。',
      );
    }
    const order = descriptor.order ?? 0;
    if (typeof order !== 'number' || !Number.isFinite(order)) {
      throw new AppError(400, 'SLOT_DESCRIPTOR_INVALID', 'slot order 必须是有限数字。');
    }
    const entry = {
      slot: slotName,
      moduleId,
      id,
      label: descriptor.label.trim(),
      title,
      description,
      order,
    };
    const key = `${slotName}\u0000${id}`;
    for (const existing of this.entries.values()) {
      if (existing.slot === slotName && existing.id === id) {
        throw new AppError(
          409,
          'SLOT_CONFLICT',
          `slot ${slotName} 的 id ${id} 已由模块 ${existing.moduleId} 注册。`,
        );
      }
    }
    return { key, entry };
  }

  commit(moduleId, pendingEntries, pendingKeys = new Set()) {
    for (const { key, entry } of pendingEntries) {
      if (this.entries.has(key)) {
        // Same-module duplicate during register is caught here.
        throw new AppError(
          409,
          'SLOT_CONFLICT',
          `slot ${entry.slot} 的 id ${entry.id} 重复注册。`,
        );
      }
      for (const existing of this.entries.values()) {
        if (existing.slot === entry.slot && existing.id === entry.id) {
          throw new AppError(
            409,
            'SLOT_CONFLICT',
            `slot ${entry.slot} 的 id ${entry.id} 已由模块 ${existing.moduleId} 注册。`,
          );
        }
      }
      // pendingKeys only keeps a per-registration set; the final duplicate
      // check across modules happens against the live registry above.
      if (pendingKeys.has(key)) {
        throw new AppError(409, 'SLOT_CONFLICT', '同一次注册中出现了重复的 slot。');
      }
      pendingKeys.add(key);
      this.entries.set(key, entry);
    }
  }

  removeOwner(moduleId) {
    for (const [key, entry] of this.entries) {
      if (entry.moduleId === moduleId) this.entries.delete(key);
    }
  }

  list() {
    return [...this.entries.values()]
      .map((entry) => ({ ...entry }))
      .sort((a, b) => {
        const rank = rankOf(a.slot) - rankOf(b.slot);
        if (rank !== 0) return rank;
        if (a.slot !== b.slot) return a.slot.localeCompare(b.slot);
        if (a.order !== b.order) return a.order - b.order;
        if (a.moduleId !== b.moduleId) return a.moduleId.localeCompare(b.moduleId);
        return a.id.localeCompare(b.id);
      });
  }
}
