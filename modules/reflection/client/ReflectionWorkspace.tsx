import * as React from 'react';
import { ApiError, apiRequest } from '../../../packages/web-client/src/api';
import { AnchorWorkspace } from './AnchorWorkspace';
import { ReflectionDrawer } from './ReflectionDrawer';
import { ReflectionOverview } from './ReflectionOverview';
import { ReflectionReview } from './ReflectionReview';
import { ReflectionSearch } from './ReflectionSearch';
import {
  ANCHOR_STATUSES,
  AnchorStatus,
  REVIEW_RANGES,
  ReviewRange,
  anchorStatusClass,
  withinReviewRange,
} from './reflection-status';

const REFLECTION_API = '/api/v1/m/reflection';
const MAX_BODY_CHARS = 10_000;
const MAX_NAME_CHARS = 40;
const MAX_ANCHOR_CHARS = 10_000;

interface ReflectionTag {
  id: string;
  name: string;
}

interface ReflectionEntry {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  dimensions: ReflectionTag[];
  anchorCount: number;
  anchorStatusCounts?: Partial<Record<AnchorStatus, number>>;
}

interface ReflectionDimension extends ReflectionTag {
  createdAt: string;
  updatedAt: string;
  reflectionCount: number;
}

interface AnchorReflection {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

interface AnchorEntry {
  id: string;
  reflectionId: string | null;
  body: string;
  versionNo: number;
  createdAt: string;
  updatedAt: string;
  status: AnchorStatus;
  statusChangedAt: string | null;
  archivedAt: string | null;
  reflection: AnchorReflection | null;
}

interface ReflectionWorkspaceProps {
  apiBase: string;
  token: string | null;
}

interface EditorSession {
  mode: 'create' | 'edit';
  id: string | null;
  initialBody: string;
  initialDimensionIds: string[];
}

interface NewAnchorDraft {
  key: number;
  body: string;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '这次操作没有完成，请重试。';
}

function splitNewNames(raw: string): string[] {
  return raw
    .split(/[,，、\r\n]+/)
    .map((name) => name.trim())
    .filter(Boolean);
}

function sameIds(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const sortedLeft = [...left].sort();
  const sortedRight = [...right].sort();
  return sortedLeft.every((id, index) => id === sortedRight[index]);
}

function formatReflectionTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function normalizeName(value: string): string {
  return value.trim();
}

function excerpt(body: string, length = 38): string {
  const singleLine = body.replace(/\s+/g, ' ').trim();
  return singleLine.length > length ? `${singleLine.slice(0, length)}…` : singleLine;
}

function anchorSummary(entry: ReflectionEntry): string {
  if (entry.anchorCount <= 0) return '暂无锚点';
  const counts = entry.anchorStatusCounts ?? {};
  const parts = ANCHOR_STATUSES
    .filter((status) => (counts[status] ?? 0) > 0)
    .map((status) => `${status} ${counts[status]}`);
  return `锚点 ${entry.anchorCount}${parts.length > 0 ? ` · ${parts.join(' · ')}` : ''}`;
}

/**
 * Reflection's own browser workspace. It only calls the module's HTTP API;
 * it never receives a database handle and never handles authentication.
 */
export function ReflectionWorkspace({ apiBase, token }: ReflectionWorkspaceProps) {
  const [section, setSection] = React.useState<'reflections' | 'anchors' | 'overview'>('reflections');
  const [reflections, setReflections] = React.useState<ReflectionEntry[]>([]);
  const [dimensions, setDimensions] = React.useState<ReflectionDimension[]>([]);
  const [allAnchors, setAllAnchors] = React.useState<AnchorEntry[]>([]);
  const [filterId, setFilterId] = React.useState('');
  const [archiveView, setArchiveView] = React.useState<'active' | 'archived'>('active');
  const [range, setRange] = React.useState<ReviewRange>('all');
  const [initialLoading, setInitialLoading] = React.useState(true);
  const [listLoading, setListLoading] = React.useState(false);
  const [listError, setListError] = React.useState('');
  const [notice, setNoticeText] = React.useState('');
  const [noticeUndo, setNoticeUndo] = React.useState<(() => void) | null>(null);
  const noticeTimerRef = React.useRef<number | null>(null);
  const [archiveBusyId, setArchiveBusyId] = React.useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const [toolsOpen, setToolsOpen] = React.useState(false);
  const [overflowOpen, setOverflowOpen] = React.useState(false);

  const [editor, setEditor] = React.useState<EditorSession | null>(null);
  const [body, setBody] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [newNames, setNewNames] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState('');
  const [discardConfirm, setDiscardConfirm] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const [removedIds, setRemovedIds] = React.useState<string[]>([]);
  const [chosenIds, setChosenIds] = React.useState<string[]>([]);
  const [newAnchorDrafts, setNewAnchorDrafts] = React.useState<NewAnchorDraft[]>([]);
  const [newAnchorInput, setNewAnchorInput] = React.useState('');
  const [anchorDraftError, setAnchorDraftError] = React.useState('');
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [anchorPickerQuery, setAnchorPickerQuery] = React.useState('');
  const [anchorFocusNonce, setAnchorFocusNonce] = React.useState(0);
  const newAnchorKeyRef = React.useRef(0);
  const anchorSectionRef = React.useRef<HTMLElement>(null);

  const [anchorSourceId, setAnchorSourceId] = React.useState<string | null>(null);
  const [focusAnchor, setFocusAnchor] = React.useState<{ id: string; nonce: number } | null>(null);
  const [pendingReflectionId, setPendingReflectionId] = React.useState<string | null>(null);
  const [locatedReflectionId, setLocatedReflectionId] = React.useState<string | null>(null);

  const [dimensionsOpen, setDimensionsOpen] = React.useState(false);
  const [newDimensionName, setNewDimensionName] = React.useState('');
  const [renamingDimensionId, setRenamingDimensionId] = React.useState<string | null>(null);
  const [renamingName, setRenamingName] = React.useState('');
  const [confirmingDimensionId, setConfirmingDimensionId] = React.useState<string | null>(null);
  const [dimensionBusy, setDimensionBusy] = React.useState<string | null>(null);
  const [dimensionError, setDimensionError] = React.useState('');

  const writeButtonRef = React.useRef<HTMLButtonElement>(null);
  const returnFocusRef = React.useRef<HTMLElement | null>(null);
  const overlayWasOpenRef = React.useRef(false);
  const focusAnchorNonceRef = React.useRef(0);
  const reflectionCardRefs = React.useRef(new Map<string, HTMLElement>());
  const overflowRef = React.useRef<HTMLDivElement>(null);
  const overlayOpen = editor !== null || dimensionsOpen || reviewOpen;
  const dirty = editor !== null && (
    body !== editor.initialBody
    || newNames.trim() !== ''
    || !sameIds(selectedIds, editor.initialDimensionIds)
    || removedIds.length > 0
    || chosenIds.length > 0
    || newAnchorDrafts.length > 0
  );

  const tokenRef = token;

  React.useEffect(() => () => {
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
  }, []);

  React.useEffect(() => {
    if (!overflowOpen) return undefined;
    function onPointerDown(event: PointerEvent) {
      const target = event.target instanceof Node ? event.target : null;
      if (target && overflowRef.current?.contains(target)) return;
      setOverflowOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOverflowOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [overflowOpen]);

  // Routine feedback is brief and can carry one recovery action. Errors keep
  // their own persistent alerts and never disappear on a timer.
  function setNotice(message: string, undo: (() => void) | null = null) {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNoticeText(message);
    setNoticeUndo(message && undo ? () => undo : null);
    if (message) {
      noticeTimerRef.current = window.setTimeout(() => {
        noticeTimerRef.current = null;
        setNoticeText('');
        setNoticeUndo(null);
      }, undo ? 9000 : 4500);
    }
  }

  const readReflections = React.useCallback(async (
    dimensionId: string,
    archived: 'active' | 'archived' = 'active',
  ): Promise<ReflectionEntry[]> => {
    const params = new URLSearchParams();
    if (dimensionId) params.set('dimensionId', dimensionId);
    params.set('archived', archived === 'archived' ? 'true' : 'false');
    const query = `?${params.toString()}`;
    const result = await apiRequest<{ reflections: ReflectionEntry[] }>(
      apiBase,
      `${REFLECTION_API}/reflections${query}`,
      { token: tokenRef },
    );
    return result.reflections;
  }, [apiBase, tokenRef]);

  const readDimensions = React.useCallback(async (): Promise<ReflectionDimension[]> => {
    const result = await apiRequest<{ dimensions: ReflectionDimension[] }>(
      apiBase,
      `${REFLECTION_API}/dimensions`,
      { token: tokenRef },
    );
    return result.dimensions;
  }, [apiBase, tokenRef]);

  const readAnchors = React.useCallback(async (): Promise<AnchorEntry[]> => {
    const result = await apiRequest<{ anchors: AnchorEntry[] }>(
      apiBase,
      `${REFLECTION_API}/anchors`,
      { token: tokenRef },
    );
    return result.anchors;
  }, [apiBase, tokenRef]);

  React.useEffect(() => {
    let current = true;
    if (!tokenRef) {
      setListError('登录状态已失效，请重新登录。');
      setInitialLoading(false);
      return () => { current = false; };
    }
    setInitialLoading(true);
    void Promise.all([readDimensions(), readReflections('', 'active'), readAnchors()])
      .then(([nextDimensions, nextReflections, nextAnchors]) => {
        if (!current) return;
        setDimensions(nextDimensions);
        setReflections(nextReflections);
        setAllAnchors(nextAnchors);
        setListError('');
      })
      .catch((caught: unknown) => {
        if (current) setListError(messageOf(caught));
      })
      .finally(() => {
        if (current) setInitialLoading(false);
      });
    return () => { current = false; };
  }, [readAnchors, readDimensions, readReflections, tokenRef]);

  React.useEffect(() => {
    if (overlayWasOpenRef.current && !overlayOpen) {
      const target = returnFocusRef.current;
      returnFocusRef.current = null;
      if (target && target.isConnected) target.focus();
      else writeButtonRef.current?.focus();
    }
    overlayWasOpenRef.current = overlayOpen;
  }, [overlayOpen]);

  React.useEffect(() => {
    if (!locatedReflectionId) return undefined;
    const timer = window.setTimeout(() => setLocatedReflectionId(null), 3800);
    return () => window.clearTimeout(timer);
  }, [locatedReflectionId]);

  // Search/filter navigation waits for the unfiltered list to contain the
  // requested id, then scrolls to it and opens the normal editor drawer.
  React.useEffect(() => {
    if (!pendingReflectionId || initialLoading || listLoading) return;
    const target = reflections.find((entry) => entry.id === pendingReflectionId);
    setPendingReflectionId(null);
    if (!target) {
      setListError('这条反思已不在当前列表中，可能已被删除。');
      return;
    }
    setLocatedReflectionId(target.id);
    const card = reflectionCardRefs.current.get(target.id);
    if (card) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      card.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    openEdit(target);
  }, [pendingReflectionId, initialLoading, listLoading, reflections]);

  React.useEffect(() => {
    if (!editor || anchorFocusNonce === 0) return;
    const node = anchorSectionRef.current;
    if (!node) return;
    node.scrollIntoView({ block: 'start', behavior: 'auto' });
    const input = node.querySelector<HTMLElement>('#cadence-reflection-new-anchor');
    input?.focus({ preventScroll: true });
  }, [editor, anchorFocusNonce]);

  function rememberFocusTarget() {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  async function refreshData(nextFilterId: string, nextArchiveView: 'active' | 'archived' = archiveView) {
    setListLoading(true);
    try {
      const [nextDimensions, nextReflections, nextAnchors] = await Promise.all([
        readDimensions(),
        readReflections(nextFilterId, nextArchiveView),
        readAnchors(),
      ]);
      setDimensions(nextDimensions);
      setReflections(nextReflections);
      setAllAnchors(nextAnchors);
      setListError('');
    } catch (caught) {
      setListError(messageOf(caught));
    } finally {
      setListLoading(false);
    }
  }

  function resetAnchorDrafts() {
    setRemovedIds([]);
    setChosenIds([]);
    setNewAnchorDrafts([]);
    setNewAnchorInput('');
    setAnchorDraftError('');
    setPickerOpen(false);
    setAnchorPickerQuery('');
  }

  function closeEditor() {
    setEditor(null);
    setBody('');
    setSelectedIds([]);
    setNewNames('');
    setFormError('');
    setDiscardConfirm(false);
    setDeleteConfirmOpen(false);
    setAnchorFocusNonce(0);
    resetAnchorDrafts();
  }

  function openCreate() {
    rememberFocusTarget();
    setNotice('');
    setEditor({ mode: 'create', id: null, initialBody: '', initialDimensionIds: [] });
    setBody('');
    setSelectedIds([]);
    setNewNames('');
    setFormError('');
    setDiscardConfirm(false);
    setDeleteConfirmOpen(false);
    setAnchorFocusNonce(0);
    resetAnchorDrafts();
  }

  function openEdit(entry: ReflectionEntry, focusAnchors = false) {
    rememberFocusTarget();
    setNotice('');
    const dimensionIds = entry.dimensions.map((dimension) => dimension.id);
    setEditor({ mode: 'edit', id: entry.id, initialBody: entry.body, initialDimensionIds: dimensionIds });
    setBody(entry.body);
    setSelectedIds(dimensionIds);
    setNewNames('');
    setFormError('');
    setDiscardConfirm(false);
    setDeleteConfirmOpen(false);
    setAnchorFocusNonce(focusAnchors ? (current) => current + 1 : 0);
    resetAnchorDrafts();
  }

  function requestCloseEditor() {
    if (submitting || deleting) return;
    if (deleteConfirmOpen) {
      setDeleteConfirmOpen(false);
      return;
    }
    if (discardConfirm) {
      setDiscardConfirm(false);
      return;
    }
    if (dirty) {
      setDiscardConfirm(true);
      return;
    }
    closeEditor();
  }

  function toggleDimension(id: string, checked: boolean) {
    setSelectedIds((current) => {
      if (checked) return current.includes(id) ? current : [...current, id];
      return current.filter((item) => item !== id);
    });
  }

  function toggleRemovedAnchor(id: string) {
    setAnchorDraftError('');
    setRemovedIds((current) => (
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    ));
  }

  function undoChosenAnchor(id: string) {
    setAnchorDraftError('');
    setChosenIds((current) => current.filter((item) => item !== id));
  }

  function chooseExistingAnchor(anchor: AnchorEntry) {
    if (!editor || chosenIds.includes(anchor.id)) return;
    setAnchorDraftError('');
    setChosenIds((current) => (current.includes(anchor.id) ? current : [...current, anchor.id]));
    setPickerOpen(false);
    setAnchorPickerQuery('');
  }

  function addAnchorDraft() {
    if (!editor) return;
    const text = newAnchorInput.trim();
    if (!text) {
      setAnchorDraftError('先写下一句想守住的方向，再点“添加”。');
      return;
    }
    if ([...text].length > MAX_ANCHOR_CHARS) {
      setAnchorDraftError(`锚点正文最多 ${MAX_ANCHOR_CHARS} 个字符。`);
      return;
    }
    newAnchorKeyRef.current += 1;
    setNewAnchorDrafts((current) => [...current, { key: newAnchorKeyRef.current, body: text }]);
    setNewAnchorInput('');
    setAnchorDraftError('');
  }

  async function saveReflection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || submitting || deleting) return;
    setFormError('');
    setNotice('');
    if (deleteConfirmOpen) return;
    const characterCount = [...body].length;
    if (!body.trim()) {
      setFormError('先写下一点你想留下的内容。');
      return;
    }
    if (characterCount > MAX_BODY_CHARS) {
      setFormError(`正文已有 ${characterCount} 个字符，请精简到 ${MAX_BODY_CHARS} 个以内。`);
      return;
    }
    const names = splitNewNames(newNames);
    if (names.some((name) => [...name].length > MAX_NAME_CHARS)) {
      setFormError(`新维度名每个最多 ${MAX_NAME_CHARS} 个字符。`);
      return;
    }
    if (newAnchorInput.trim()) {
      setAnchorDraftError('输入框里还有尚未添加的新锚点。先点“添加”，或清空后再保存。');
      return;
    }
    if (chosenIds.some((id) => !allAnchors.some((anchor) => anchor.id === id))) {
      setFormError('已选择的锚点中有一条已不存在。请重新选择锚点后再保存。');
      return;
    }
    const anchorChanges = {
      create: newAnchorDrafts.map((draft) => ({ body: draft.body })),
      bind: chosenIds.map((id) => {
        const anchor = allAnchors.find((item) => item.id === id)!;
        return { id, fromReflectionId: anchor.reflectionId };
      }),
      unbind: removedIds,
    };
    const hasAnchorChanges = anchorChanges.create.length + anchorChanges.bind.length + anchorChanges.unbind.length > 0;
    const changes: {
      body: string;
      dimensionIds: string[];
      newDimensionNames: string[];
      anchorChanges?: typeof anchorChanges;
    } = { body, dimensionIds: selectedIds, newDimensionNames: names };
    if (hasAnchorChanges) changes.anchorChanges = anchorChanges;
    setSubmitting(true);
    try {
      const result = editor.id
        ? await apiRequest<{ reflection: ReflectionEntry }>(
          apiBase,
          `${REFLECTION_API}/reflections/${encodeURIComponent(editor.id)}`,
          { method: 'PATCH', token: tokenRef, body: changes },
        )
        : await apiRequest<{ reflection: ReflectionEntry }>(
          apiBase,
          `${REFLECTION_API}/reflections`,
          { method: 'POST', token: tokenRef, body: changes },
        );
      setNotice(
        editor.mode === 'edit'
          ? hasAnchorChanges ? '修改已保存，锚点变更已一起生效。' : '修改已保存。'
          : hasAnchorChanges ? '这条反思和锚点已保存。' : '这条反思已保存。',
      );
      closeEditor();
      const nextFilterId = filterId && !result.reflection.dimensions.some((dimension) => dimension.id === filterId)
        ? ''
        : filterId;
      if (nextFilterId !== filterId) setFilterId(nextFilterId);
      await refreshData(nextFilterId, archiveView);
    } catch (caught) {
      if (caught instanceof ApiError && (caught.code === 'ANCHOR_BINDING_CONFLICT' || caught.code === 'ANCHOR_NOT_FOUND')) {
        setFormError(`${messageOf(caught)} 锚点归属已刷新，请重新确认锚点选择后再保存。`);
        resetAnchorDrafts();
        try {
          const nextAnchors = await readAnchors();
          setAllAnchors(nextAnchors);
        } catch {
          // Keep the original conflict visible; the next refresh can catch up.
        }
      } else {
        setFormError(messageOf(caught));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteReflection() {
    if (!editor?.id || deleting || submitting) return;
    setDeleting(true);
    setFormError('');
    setNotice('');
    try {
      await apiRequest<{ deleted: true; id: string }>(
        apiBase,
        `${REFLECTION_API}/reflections/${encodeURIComponent(editor.id)}`,
        { method: 'DELETE', token: tokenRef },
      );
      closeEditor();
      setNotice('这条反思已删除。');
      await refreshData(filterId, archiveView);
    } catch (caught) {
      setDeleteConfirmOpen(false);
      setFormError(messageOf(caught));
    } finally {
      setDeleting(false);
    }
  }

  async function chooseFilter(nextId: string) {
    setFilterId(nextId);
    setListError('');
    setNotice('');
    await refreshData(nextId, archiveView);
  }

  function showReflectionTarget(reflectionId: string, archived = false) {
    setNotice('');
    setListError('');
    setAnchorSourceId(null);
    setFocusAnchor(null);
    setFilterId('');
    setRange('all');
    setArchiveView(archived ? 'archived' : 'active');
    setSection('reflections');
    setPendingReflectionId(reflectionId);
    void refreshData('', archived ? 'archived' : 'active');
  }

  function showAnchorsForReflection(reflectionId: string) {
    setNotice('');
    setListError('');
    setPendingReflectionId(null);
    setLocatedReflectionId(null);
    setFocusAnchor(null);
    setAnchorSourceId(reflectionId);
    setSection('anchors');
  }

  function showAnchorFromSearch(anchorId: string) {
    setNotice('');
    setListError('');
    setPendingReflectionId(null);
    setLocatedReflectionId(null);
    setAnchorSourceId(null);
    focusAnchorNonceRef.current += 1;
    setFocusAnchor({ id: anchorId, nonce: focusAnchorNonceRef.current });
    setSection('anchors');
  }

  async function restoreArchivedById(id: string) {
    setListError('');
    setNotice('正在恢复…');
    try {
      await apiRequest<{ reflection: ReflectionEntry }>(
        apiBase,
        `${REFLECTION_API}/reflections/${encodeURIComponent(id)}/archive`,
        { method: 'PATCH', token: tokenRef, body: { archived: false } },
      );
      setNotice('已恢复到日常列表。');
      await refreshData(filterId, archiveView);
    } catch (caught) {
      setNotice('');
      setListError(messageOf(caught));
    }
  }

  async function changeReflectionArchive(entry: ReflectionEntry, archived: boolean) {
    if (archiveBusyId) return;
    setArchiveBusyId(entry.id);
    setListError('');
    setNotice('');
    try {
      await apiRequest<{ reflection: ReflectionEntry }>(
        apiBase,
        `${REFLECTION_API}/reflections/${encodeURIComponent(entry.id)}/archive`,
        { method: 'PATCH', token: tokenRef, body: { archived } },
      );
      setReflections((current) => current.filter((item) => item.id !== entry.id));
      if (archived) {
        setNotice('已归档，可在“已归档”里恢复。', () => { void restoreArchivedById(entry.id); });
      } else {
        setNotice('已恢复到日常列表。');
      }
      await refreshData(filterId, archiveView);
    } catch (caught) {
      setListError(messageOf(caught));
    } finally {
      setArchiveBusyId(null);
    }
  }

  async function switchArchiveView(next: 'active' | 'archived') {
    if (next === archiveView || listLoading) return;
    setArchiveView(next);
    setLocatedReflectionId(null);
    setListError('');
    setNotice('');
    await refreshData(filterId, next);
  }

  function openReview() {
    rememberFocusTarget();
    setNotice('');
    setOverflowOpen(false);
    setReviewOpen(true);
  }

  function closeReview() {
    setReviewOpen(false);
  }

  function openDimensions() {
    rememberFocusTarget();
    setNotice('');
    setNewDimensionName('');
    setRenamingDimensionId(null);
    setRenamingName('');
    setConfirmingDimensionId(null);
    setDimensionError('');
    setOverflowOpen(false);
    setDimensionsOpen(true);
  }

  function requestCloseDimensions() {
    if (dimensionBusy) return;
    setDimensionsOpen(false);
    setDimensionError('');
    setConfirmingDimensionId(null);
    setRenamingDimensionId(null);
    setRenamingName('');
  }

  function beginRenaming(dimension: ReflectionDimension) {
    setRenamingDimensionId(dimension.id);
    setRenamingName(dimension.name);
    setConfirmingDimensionId(null);
    setDimensionError('');
    setNotice('');
  }

  async function createDimension(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dimensionBusy) return;
    setDimensionError('');
    setNotice('');
    const name = normalizeName(newDimensionName);
    if (!name) {
      setDimensionError('请输入维度名。');
      return;
    }
    if ([...name].length > MAX_NAME_CHARS) {
      setDimensionError(`维度名最多 ${MAX_NAME_CHARS} 个字符。`);
      return;
    }
    setDimensionBusy('create');
    try {
      const result = await apiRequest<{ dimension: ReflectionDimension }>(
        apiBase,
        `${REFLECTION_API}/dimensions`,
        { method: 'POST', token: tokenRef, body: { name } },
      );
      setNewDimensionName('');
      setNotice(`已新建维度“${result.dimension.name}”。`);
      await refreshData(filterId);
    } catch (caught) {
      setDimensionError(messageOf(caught));
    } finally {
      setDimensionBusy(null);
    }
  }

  async function saveRenaming(id: string) {
    if (dimensionBusy) return;
    setDimensionError('');
    setNotice('');
    const name = normalizeName(renamingName);
    if (!name) {
      setDimensionError('维度名不能为空。');
      return;
    }
    if ([...name].length > MAX_NAME_CHARS) {
      setDimensionError(`维度名最多 ${MAX_NAME_CHARS} 个字符。`);
      return;
    }
    setDimensionBusy('rename');
    try {
      const result = await apiRequest<{ dimension: ReflectionDimension }>(
        apiBase,
        `${REFLECTION_API}/dimensions/${encodeURIComponent(id)}`,
        { method: 'PATCH', token: tokenRef, body: { name } },
      );
      setRenamingDimensionId(null);
      setRenamingName('');
      setNotice(`维度已改名为“${result.dimension.name}”。`);
      await refreshData(filterId);
    } catch (caught) {
      setDimensionError(messageOf(caught));
    } finally {
      setDimensionBusy(null);
    }
  }

  async function deleteDimension(id: string) {
    if (dimensionBusy) return;
    setDimensionError('');
    setNotice('');
    setDimensionBusy('delete');
    try {
      await apiRequest<{ deleted: true; id: string }>(
        apiBase,
        `${REFLECTION_API}/dimensions/${encodeURIComponent(id)}`,
        { method: 'DELETE', token: tokenRef },
      );
      setConfirmingDimensionId(null);
      if (renamingDimensionId === id) setRenamingDimensionId(null);
      setSelectedIds((current) => current.filter((item) => item !== id));
      const nextFilterId = filterId === id ? '' : filterId;
      setFilterId(nextFilterId);
      setNotice('维度已删除，反思原文仍然保留。');
      await refreshData(nextFilterId);
    } catch (caught) {
      setDimensionError(messageOf(caught));
    } finally {
      setDimensionBusy(null);
    }
  }

  if (initialLoading) {
    return (
      <section className="cadence-card cadence-reflection-loading" role="status">
        <span className="cadence-spinner" aria-hidden="true" />
        <p>正在打开你的反思记录…</p>
      </section>
    );
  }

  const filteredDimension = dimensions.find((dimension) => dimension.id === filterId);
  const visibleReflections = reflections.filter((entry) => withinReviewRange(entry.createdAt, range));
  const reflectionFilterCount = (filterId !== '' ? 1 : 0)
    + (range !== 'all' ? 1 : 0)
    + (archiveView === 'archived' ? 1 : 0);
  const characterCount = [...body].length;
  const previewNewNames = splitNewNames(newNames).filter((name, index, list) => (
    list.findIndex((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase()) === index
  ));
  const boundAnchors = editor?.mode === 'edit'
    ? allAnchors.filter((anchor) => anchor.reflectionId === editor.id)
    : [];
  const chosenAnchors = chosenIds
    .map((id) => allAnchors.find((anchor) => anchor.id === id))
    .filter((anchor): anchor is AnchorEntry => Boolean(anchor));
  const pickerCandidates = allAnchors.filter((anchor) => (
    // A new reflection has no existing bindings, so unbound anchors are valid
    // choices too. Only edit mode excludes anchors already bound to this item.
    (editor?.mode !== 'edit' || anchor.reflectionId !== editor.id)
    && !chosenIds.includes(anchor.id)
  ));
  const pickerQuery = anchorPickerQuery.trim().toLocaleLowerCase();
  const filteredPickerCandidates = pickerQuery
    ? pickerCandidates.filter((anchor) => (
      anchor.body.toLocaleLowerCase().includes(pickerQuery)
      || (anchor.reflection?.body ?? '').toLocaleLowerCase().includes(pickerQuery)
    ))
    : pickerCandidates;
  const unboundCandidates = filteredPickerCandidates.filter((anchor) => anchor.reflectionId === null);
  const otherCandidates = filteredPickerCandidates.filter((anchor) => anchor.reflectionId !== null);

  function switchSection(next: 'reflections' | 'anchors' | 'overview') {
    if (next === section) return;
    setNotice('');
    setListError('');
    setAnchorSourceId(null);
    setFocusAnchor(null);
    setPendingReflectionId(null);
    setLocatedReflectionId(null);
    setToolsOpen(false);
    setOverflowOpen(false);
    setSection(next);
    if (next === 'reflections') void refreshData(filterId, archiveView);
  }

  function renderAnchorItem(anchor: AnchorEntry, kind: 'bound' | 'chosen') {
    const isRemoved = kind === 'bound' && removedIds.includes(anchor.id);
    return (
      <li
        key={anchor.id}
        className={`cadence-reflection-anchor-item${isRemoved ? ' is-pending-removal' : ''}${kind === 'chosen' ? ' is-chosen' : ''}`}
      >
        <div className="cadence-reflection-anchor-item-main">
          <div className="cadence-reflection-anchor-item-meta">
            <span className={`cadence-status-badge ${anchorStatusClass(anchor.status)}`}>{anchor.status}</span>
            <span>第 {anchor.versionNo} 版</span>
            {kind === 'chosen' && (
              <span className="cadence-reflection-anchor-source">
                {anchor.reflection ? `来自：${excerpt(anchor.reflection.body, 28)}` : '来自：未关联反思'}
              </span>
            )}
            {isRemoved && <span className="cadence-reflection-anchor-pending">保存后移出 · 可撤销</span>}
          </div>
          <p className="cadence-reflection-anchor-item-body">{anchor.body}</p>
        </div>
        <button
          type="button"
          className="cadence-reflection-anchor-item-action"
          onClick={() => (kind === 'bound' ? toggleRemovedAnchor(anchor.id) : undoChosenAnchor(anchor.id))}
          disabled={submitting}
        >
          {kind === 'chosen' ? '撤销选择' : isRemoved ? '撤销移出' : '移出'}
        </button>
      </li>
    );
  }

  return (
    <>
      <div
        className={`cadence-reflection${section === 'overview' ? ' is-overview' : ''}`}
        aria-hidden={overlayOpen || undefined}
        inert={overlayOpen ? true : undefined}
      >
        <header className="cadence-reflection-topbar">
          <nav className="cadence-reflection-tabs" role="tablist" aria-label="反思、锚点与概览">
            <button
              type="button"
              role="tab"
              aria-selected={section === 'reflections'}
              className={section === 'reflections' ? 'is-active' : ''}
              onClick={() => switchSection('reflections')}
            >
              反思
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'anchors'}
              className={section === 'anchors' ? 'is-active' : ''}
              onClick={() => switchSection('anchors')}
            >
              锚点
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'overview'}
              className={section === 'overview' ? 'is-active' : ''}
              onClick={() => switchSection('overview')}
            >
              概览
            </button>
          </nav>
          <div className="cadence-reflection-top-actions">
            {section === 'reflections' && archiveView === 'active' && (
              <button
                ref={writeButtonRef}
                type="button"
                className="cadence-button cadence-button-primary cadence-reflection-write"
                onClick={openCreate}
                disabled={listLoading}
              >
                写一条反思
              </button>
            )}
            {section !== 'overview' && (
              <button
                type="button"
                className="cadence-reflection-tool-toggle"
                aria-expanded={toolsOpen}
                aria-controls="cadence-reflection-tools"
                onClick={() => setToolsOpen((open) => !open)}
              >
                {section === 'reflections' ? `筛选${reflectionFilterCount > 0 ? ` · ${reflectionFilterCount}` : ''}` : '搜索'}
              </button>
            )}
            <div className="cadence-reflection-overflow" ref={overflowRef}>
              <button
                type="button"
                className="cadence-reflection-overflow-trigger"
                aria-label="更多操作"
                aria-haspopup="menu"
                aria-expanded={overflowOpen}
                onClick={() => setOverflowOpen((open) => !open)}
              >
                ···
              </button>
              {overflowOpen && (
                <div className="cadence-overflow-menu" role="menu" aria-label="更多操作">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setOverflowOpen(false); openReview(); }}
                  >
                    回顾
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setOverflowOpen(false); openDimensions(); }}
                  >
                    管理维度
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {section !== 'overview' && toolsOpen && (
          <div id="cadence-reflection-tools" className="cadence-reflection-tools-panel">
            <ReflectionSearch
              key={section}
              apiBase={apiBase}
              token={tokenRef}
              embedded
              onNavigate={() => setToolsOpen(false)}
              onOpenReflection={showReflectionTarget}
              onOpenAnchor={showAnchorFromSearch}
            />
            {section === 'reflections' && (
              <>
                <div className="cadence-reflection-tools-row">
                  <div className="cadence-segmented cadence-list-view cadence-reflection-view-switch" role="group" aria-label="查看当前或已归档的反思">
                    <button
                      type="button"
                      className={archiveView === 'active' ? 'is-active' : ''}
                      aria-pressed={archiveView === 'active'}
                      onClick={() => void switchArchiveView('active')}
                      disabled={listLoading}
                    >
                      当前
                    </button>
                    <button
                      type="button"
                      className={archiveView === 'archived' ? 'is-active' : ''}
                      aria-pressed={archiveView === 'archived'}
                      onClick={() => void switchArchiveView('archived')}
                      disabled={listLoading}
                    >
                      已归档
                    </button>
                  </div>
                  <div className="cadence-reflection-filters" role="group" aria-label="按维度筛选">
                    <button
                      type="button"
                      className={`cadence-reflection-filter-chip${filterId === '' ? ' is-active' : ''}`}
                      aria-pressed={filterId === ''}
                      onClick={() => { if (filterId !== '') void chooseFilter(''); }}
                      disabled={listLoading}
                    >
                      全部
                    </button>
                    {dimensions.map((dimension) => (
                      <button
                        key={dimension.id}
                        type="button"
                        className={`cadence-reflection-filter-chip${filterId === dimension.id ? ' is-active' : ''}`}
                        aria-pressed={filterId === dimension.id}
                        onClick={() => { if (filterId !== dimension.id) void chooseFilter(dimension.id); }}
                        disabled={listLoading}
                      >
                        <span className="cadence-reflection-chip-name">{dimension.name}</span>
                        <span className="cadence-reflection-chip-count">{dimension.reflectionCount}</span>
                      </button>
                    ))}
                  </div>
                  {(filterId !== '' || range !== 'all') && (
                    <button
                      type="button"
                      className="cadence-button cadence-button-quiet cadence-button-compact cadence-clear-filters"
                      onClick={() => {
                        if (filterId !== '') void chooseFilter('');
                        setRange('all');
                      }}
                    >
                      清除筛选
                    </button>
                  )}
                </div>
                <div className="cadence-list-filters cadence-reflection-time-filters" role="group" aria-label="按写下时间筛选">
                  <span className="cadence-list-filter-label">写下时间</span>
                  <div className="cadence-segmented cadence-list-range">
                    {REVIEW_RANGES.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={range === option.value ? 'is-active' : ''}
                        aria-pressed={range === option.value}
                        onClick={() => setRange(option.value)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
        {section === 'overview' ? (
          <ReflectionOverview apiBase={apiBase} token={tokenRef} />
        ) : section === 'anchors' ? (
          <AnchorWorkspace
            apiBase={apiBase}
            token={tokenRef}
            sourceReflectionId={anchorSourceId}
            onClearSourceFilter={() => setAnchorSourceId(null)}
            onViewReflection={showReflectionTarget}
            focusAnchor={focusAnchor}
          />
        ) : (
          <>
            {notice && !overlayOpen && (
              <div className="cadence-alert cadence-alert-success cadence-reflection-notice" role="status">
                <span>{notice}</span>
                {noticeUndo && (
                  <button
                    type="button"
                    className="cadence-button cadence-button-secondary cadence-button-compact"
                    onClick={() => {
                      const undo = noticeUndo;
                      setNoticeUndo(null);
                      void undo();
                    }}
                  >
                    撤销
                  </button>
                )}
              </div>
            )}
            {listError && (
              <div className="cadence-alert cadence-reflection-error" role="alert">
                <span>{listError}</span>
                <button
                  type="button"
                  className="cadence-button cadence-button-secondary cadence-button-compact"
                  onClick={() => void refreshData(filterId, archiveView)}
                  disabled={listLoading}
                >
                  重新读取
                </button>
              </div>
            )}

            {archiveView === 'archived' && (
              <p className="cadence-archive-view-note" role="note">这里收藏着暂时放下的反思，可随时恢复。</p>
            )}

            <section className="cadence-reflection-timeline" aria-label="反思列表" aria-busy={listLoading}>
              {visibleReflections.length > 0 ? (
                <ol className="cadence-reflection-entries">
                  {visibleReflections.map((entry) => (
                    <li
                      key={entry.id}
                      ref={(node) => {
                        if (node) reflectionCardRefs.current.set(entry.id, node);
                        else reflectionCardRefs.current.delete(entry.id);
                      }}
                    >
                      <article
                        className={`cadence-reflection-entry${locatedReflectionId === entry.id ? ' is-located' : ''}`}
                        aria-labelledby={`cadence-reflection-${entry.id}`}
                      >
                        <h3 id={`cadence-reflection-${entry.id}`} className="cadence-visually-hidden">反思正文</h3>
                        <p className="cadence-reflection-body">{entry.body}</p>
                        {entry.dimensions.length > 0 && (
                          <div className="cadence-reflection-entry-tags" aria-label="已选维度">
                            {entry.dimensions.map((tag) => (
                              <span key={tag.id}>{tag.name}</span>
                            ))}
                          </div>
                        )}
                        <div className="cadence-reflection-entry-anchors">
                          <div className="cadence-reflection-anchor-summary" aria-label={anchorSummary(entry)}>
                            {entry.anchorCount > 0 ? (
                              <>
                                <span className="cadence-anchor-summary-label">锚点 {entry.anchorCount}</span>
                                {ANCHOR_STATUSES
                                  .filter((status) => (entry.anchorStatusCounts?.[status] ?? 0) > 0)
                                  .map((status) => (
                                    <span key={status} className={`cadence-anchor-summary-chip ${anchorStatusClass(status)}`}>
                                      {status} {entry.anchorStatusCounts?.[status] ?? 0}
                                    </span>
                                  ))}
                              </>
                            ) : (
                              <span className="cadence-anchor-summary-label">暂无锚点</span>
                            )}
                          </div>
                          <div className="cadence-reflection-anchor-links">
                            {archiveView === 'active' && (
                              <button
                                type="button"
                                className="cadence-reflection-anchor-link"
                                onClick={() => openEdit(entry, true)}
                                disabled={listLoading}
                                aria-label="编辑这条反思并转到锚点区"
                              >
                                添加锚点
                              </button>
                            )}
                            <button
                              type="button"
                              className="cadence-reflection-anchor-link"
                              onClick={() => showAnchorsForReflection(entry.id)}
                              disabled={listLoading}
                              aria-label="查看这条反思的锚点"
                            >
                              查看锚点
                            </button>
                          </div>
                        </div>
                        <footer className="cadence-reflection-entry-foot">
                          <p className="cadence-reflection-time">
                            <time dateTime={entry.createdAt}>{formatReflectionTime(entry.createdAt)}</time>
                            {entry.updatedAt !== entry.createdAt && <span> · 已编辑</span>}
                            {entry.archivedAt && <span> · 归档于 {formatReflectionTime(entry.archivedAt)}</span>}
                          </p>
                          <div className="cadence-reflection-card-actions">
                            {archiveView === 'archived' ? (
                              <button
                                type="button"
                                className="cadence-button cadence-button-secondary cadence-button-compact"
                                onClick={() => void changeReflectionArchive(entry, false)}
                                disabled={listLoading || archiveBusyId !== null}
                              >
                                {archiveBusyId === entry.id ? '正在恢复…' : '恢复到日常列表'}
                              </button>
                            ) : (
                              <details className="cadence-card-menu">
                                <summary aria-label={`更多操作：${excerpt(entry.body, 24)}`}>···</summary>
                                <div className="cadence-overflow-menu" role="menu">
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(event) => {
                                      event.currentTarget.closest('details')?.removeAttribute('open');
                                      openEdit(entry);
                                    }}
                                    disabled={listLoading}
                                  >
                                    编辑
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(event) => {
                                      event.currentTarget.closest('details')?.removeAttribute('open');
                                      void changeReflectionArchive(entry, true);
                                    }}
                                    disabled={listLoading || archiveBusyId !== null}
                                  >
                                    {archiveBusyId === entry.id ? '正在归档…' : '归档'}
                                  </button>
                                </div>
                              </details>
                            )}
                          </div>
                        </footer>
                      </article>
                    </li>
                  ))}
                </ol>
              ) : !listLoading && !listError ? (
                <div className="cadence-reflection-empty">
                  <p>
                    {range !== 'all'
                      ? `这个时间范围里没有${archiveView === 'archived' ? '已归档的' : ''}反思。可以切回“全部”看看。`
                      : archiveView === 'archived'
                        ? filteredDimension
                          ? `维度“${filteredDimension.name}”下没有已归档的反思。可以换一个维度看看。`
                          : '还没有已归档的反思。暂时放下的内容会出现在这里，随时可以恢复。'
                        : filteredDimension
                          ? `维度“${filteredDimension.name}”下还没有反思。可以换一个维度，或写一条并选择它。`
                          : '还没有反思。想留下什么，就从「写一条反思」开始。'}
                  </p>
                  {(filteredDimension || range !== 'all') && (
                    <button
                      type="button"
                      className="cadence-button cadence-button-secondary cadence-button-compact cadence-reflection-empty-action"
                      onClick={() => {
                        if (filterId !== '') void chooseFilter('');
                        setRange('all');
                      }}
                    >
                      查看全部
                    </button>
                  )}
                </div>
              ) : null}
            </section>
          </>
        )}
      </div>

      {editor && (
        <ReflectionDrawer
          labelledBy="cadence-reflection-editor-title"
          width="editor"
          closeDisabled={submitting || deleting}
          onClose={requestCloseEditor}
        >
          <form className="cadence-reflection-drawer-form" onSubmit={(event) => void saveReflection(event)}>
            <header className="cadence-reflection-drawer-head">
              <div>
                <p className="cadence-eyebrow">{editor.mode === 'edit' ? '编辑反思' : '新反思'}</p>
                <h2 id="cadence-reflection-editor-title">
                  {editor.mode === 'edit' ? '编辑这条反思' : '写一条反思'}
                </h2>
              </div>
              <button
                type="button"
                className="cadence-reflection-drawer-close"
                aria-label="关闭"
                onClick={requestCloseEditor}
                disabled={submitting || deleting}
              >
                ×
              </button>
            </header>
            <div className="cadence-reflection-drawer-body">
              <p className="cadence-reflection-lede">
                正文、维度和锚点在保存时一起生效；取消或关闭不会改动已有记录。
              </p>
              <label className="cadence-reflection-field" htmlFor="cadence-reflection-body">
                <span>正文</span>
                <textarea
                  id="cadence-reflection-body"
                  value={body}
                  rows={10}
                  placeholder="此刻，我想留下……"
                  onChange={(event) => setBody(event.target.value)}
                  aria-describedby="cadence-reflection-count"
                  autoFocus
                />
              </label>
              <p
                id="cadence-reflection-count"
                className={`cadence-reflection-count${characterCount > MAX_BODY_CHARS ? ' is-over' : ''}`}
              >
                {characterCount} / {MAX_BODY_CHARS} 字
              </p>
              <fieldset className="cadence-reflection-dimensions">
                <legend>维度（可多选，也可以不选）</legend>
                {dimensions.length > 0 ? (
                  <div className="cadence-reflection-chips">
                    {dimensions.map((dimension) => (
                      <label
                        key={dimension.id}
                        className={`cadence-reflection-chip${selectedIds.includes(dimension.id) ? ' is-selected' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(dimension.id)}
                          onChange={(event) => toggleDimension(dimension.id, event.target.checked)}
                        />
                        <span>{dimension.name}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="cadence-reflection-inline-hint">还没有维度。可以直接在下面输入新维度名。</p>
                )}
              </fieldset>
              <label className="cadence-reflection-field" htmlFor="cadence-reflection-new-names">
                <span>直接输入新维度名（可选）</span>
                <input
                  id="cadence-reflection-new-names"
                  type="text"
                  value={newNames}
                  placeholder="例如：成长、阅读"
                  onChange={(event) => setNewNames(event.target.value)}
                  aria-describedby="cadence-reflection-new-hint"
                />
              </label>
              <p id="cadence-reflection-new-hint" className="cadence-reflection-inline-hint">
                多个名字用逗号或顿号分开；同名维度会直接使用。
                {previewNewNames.length > 0 && ` 将使用：${previewNewNames.join('、')}。`}
              </p>

              <section
                ref={anchorSectionRef}
                className="cadence-reflection-anchors"
                aria-labelledby="cadence-reflection-anchors-title"
              >
                <div className="cadence-reflection-anchors-head">
                  <div>
                    <h3 id="cadence-reflection-anchors-title">本反思锚点</h3>
                    <p>保存后生效；锚点的正文、状态和历史仍在锚点页查看。</p>
                  </div>
                  <button
                    type="button"
                    className="cadence-button cadence-button-secondary cadence-button-compact"
                    onClick={() => {
                      setPickerOpen((current) => !current);
                      setAnchorPickerQuery('');
                      setAnchorDraftError('');
                    }}
                    aria-expanded={pickerOpen}
                    aria-controls="cadence-reflection-anchor-picker"
                    disabled={submitting}
                  >
                    {pickerOpen ? '收起已有锚点' : '选择已有锚点'}
                  </button>
                </div>

                {pickerOpen && (
                  <div id="cadence-reflection-anchor-picker" className="cadence-reflection-anchor-picker">
                    <label htmlFor="cadence-reflection-anchor-filter" className="cadence-visually-hidden">
                      在本机筛选可选择的锚点
                    </label>
                    <input
                      id="cadence-reflection-anchor-filter"
                      type="search"
                      value={anchorPickerQuery}
                      placeholder="筛选已有锚点"
                      autoFocus
                      onChange={(event) => setAnchorPickerQuery(event.target.value)}
                    />
                    {filteredPickerCandidates.length === 0 ? (
                      <p className="cadence-reflection-anchor-picker-empty">
                        {pickerQuery ? '没有符合条件的锚点。' : '没有其他可选择的锚点。可以在下面直接新增。'}
                      </p>
                    ) : (
                      <div className="cadence-reflection-anchor-picker-groups">
                        {unboundCandidates.length > 0 && (
                          <div>
                            <p className="cadence-reflection-anchor-picker-label">未关联反思</p>
                            <ul>
                              {unboundCandidates.map((anchor) => (
                                <li key={anchor.id}>
                                  <button type="button" onClick={() => chooseExistingAnchor(anchor)}>
                                    <span>{anchor.body}</span>
                                    <small>{anchor.status} · 第 {anchor.versionNo} 版</small>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {otherCandidates.length > 0 && (
                          <div>
                            <p className="cadence-reflection-anchor-picker-label">来自其他反思</p>
                            <ul>
                              {otherCandidates.map((anchor) => (
                                <li key={anchor.id}>
                                  <button type="button" onClick={() => chooseExistingAnchor(anchor)}>
                                    <span>{anchor.body}</span>
                                    <small>
                                      {anchor.status} · 来自：{excerpt(anchor.reflection?.body ?? '', 34)}
                                    </small>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {removedIds.length > 0 && (
                  <p className="cadence-reflection-anchor-pending-note" role="status">
                    已暂存移出 {removedIds.length} 条锚点；保存前不生效，保存后变为未关联，正文和历史都保留。
                  </p>
                )}
                {chosenAnchors.length > 0 && (
                  <div className="cadence-reflection-rebind-confirm" role="note" aria-label="换绑确认">
                    <strong>保存后换绑到当前{editor.mode === 'create' ? '新反思' : '反思'}</strong>
                    <ul>
                      {chosenAnchors.map((anchor) => (
                        <li key={anchor.id}>
                          从「{anchor.reflection ? excerpt(anchor.reflection.body, 26) : '未关联反思'}」移出，绑到当前{editor.mode === 'create' ? '新反思' : '反思'}
                        </li>
                      ))}
                    </ul>
                    <p>原反思的正文不变，锚点不会删除；正文、状态、状态时间和全部版本历史都保留。</p>
                  </div>
                )}

                {boundAnchors.length + chosenAnchors.length + newAnchorDrafts.length === 0 ? (
                  <p className="cadence-reflection-anchor-empty">
                    还没有锚点。可以添加一条新的，或从已有锚点里选择一个；也可以先不添加。
                  </p>
                ) : (
                  <ul className="cadence-reflection-anchor-list">
                    {boundAnchors.map((anchor) => renderAnchorItem(anchor, 'bound'))}
                    {chosenAnchors.map((anchor) => renderAnchorItem(anchor, 'chosen'))}
                    {newAnchorDrafts.map((draft) => (
                      <li key={`new-${draft.key}`} className="cadence-reflection-anchor-item is-new">
                        <div className="cadence-reflection-anchor-item-main">
                          <div className="cadence-reflection-anchor-item-meta">
                            <span className="cadence-status-badge is-unverified">未验证</span>
                            <span>新锚点 · 保存后创建第 1 版</span>
                          </div>
                          <p className="cadence-reflection-anchor-item-body">{draft.body}</p>
                        </div>
                        <button
                          type="button"
                          className="cadence-reflection-anchor-item-action"
                          onClick={() => {
                            setNewAnchorDrafts((current) => current.filter((item) => item.key !== draft.key));
                            setAnchorDraftError('');
                          }}
                          disabled={submitting}
                        >
                          移除草稿
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="cadence-reflection-new-anchor">
                  <label htmlFor="cadence-reflection-new-anchor">直接新增锚点</label>
                  <div className="cadence-reflection-new-anchor-row">
                    <input
                      id="cadence-reflection-new-anchor"
                      type="text"
                      value={newAnchorInput}
                      placeholder="写一句想守住的方向，保存反思时创建第 1 版"
                      onChange={(event) => setNewAnchorInput(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                        event.preventDefault();
                        addAnchorDraft();
                      }}
                      disabled={submitting}
                      aria-describedby="cadence-reflection-new-anchor-hint"
                    />
                    <button
                      type="button"
                      className="cadence-button cadence-button-primary cadence-button-compact"
                      onClick={addAnchorDraft}
                      disabled={submitting}
                    >
                      添加
                    </button>
                  </div>
                  <p id="cadence-reflection-new-anchor-hint" className="cadence-reflection-inline-hint">
                    这里只新增锚点；保存前不会生效，取消或关闭会全部丢弃。
                  </p>
                  {anchorDraftError && <p className="cadence-reflection-anchor-error" role="alert">{anchorDraftError}</p>}
                </div>
              </section>

              {formError && <p className="cadence-alert" role="alert">{formError}</p>}
              {discardConfirm && (
                <div className="cadence-reflection-discard" role="alertdialog" aria-label="确认放弃修改">
                  <p>有尚未保存的修改。放弃后，正文、维度、新增或换绑/移出的锚点都不会生效。</p>
                  <div>
                    <button
                      type="button"
                      className="cadence-button cadence-button-secondary cadence-button-compact"
                      onClick={() => setDiscardConfirm(false)}
                      autoFocus
                    >
                      继续编辑
                    </button>
                    <button
                      type="button"
                      className="cadence-button cadence-button-quiet"
                      onClick={closeEditor}
                    >
                      放弃并关闭
                    </button>
                  </div>
                </div>
              )}
            </div>
            <footer className="cadence-reflection-drawer-foot cadence-reflection-editor-foot">
              {deleteConfirmOpen && (
                <div className="cadence-reflection-delete-confirm cadence-reflection-editor-delete" role="alertdialog" aria-label="确认删除反思">
                  <p>
                    确定删除这条反思？删除后无法从当前数据里找回。
                    {boundAnchors.length > 0 && ' 它仍绑定着锚点，删除会被拒绝；请先把锚点移出并保存。'}
                  </p>
                  <div>
                    <button
                      type="button"
                      className="cadence-button cadence-button-danger cadence-button-compact"
                      onClick={() => void deleteReflection()}
                      disabled={deleting || submitting}
                    >
                      {deleting ? '正在删除…' : '确认删除'}
                    </button>
                    <button
                      type="button"
                      className="cadence-button cadence-button-quiet"
                      onClick={() => setDeleteConfirmOpen(false)}
                      disabled={deleting || submitting}
                      autoFocus
                    >
                      保留
                    </button>
                  </div>
                </div>
              )}
              <div className="cadence-reflection-editor-foot-row">
                {editor.mode === 'edit' && (
                  <button
                    type="button"
                    className="cadence-button cadence-button-danger-quiet cadence-reflection-delete-trigger"
                    onClick={() => {
                      setDeleteConfirmOpen(true);
                      setDiscardConfirm(false);
                      setFormError('');
                    }}
                    disabled={submitting || deleting || deleteConfirmOpen}
                  >
                    删除这条反思
                  </button>
                )}
                <div className="cadence-reflection-editor-foot-actions">
                  <button
                    type="button"
                    className="cadence-button cadence-button-secondary"
                    onClick={requestCloseEditor}
                    disabled={submitting || deleting}
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="cadence-button cadence-button-primary"
                    disabled={submitting || deleting || deleteConfirmOpen || !body.trim() || characterCount > MAX_BODY_CHARS}
                  >
                    {submitting ? '正在保存…' : editor.mode === 'edit' ? '保存修改' : '保存反思'}
                  </button>
                </div>
              </div>
            </footer>
          </form>
        </ReflectionDrawer>
      )}

      {dimensionsOpen && (
        <ReflectionDrawer
          labelledBy="cadence-reflection-dimensions-title"
          width="dimensions"
          closeDisabled={dimensionBusy !== null}
          onClose={requestCloseDimensions}
        >
          <div className="cadence-reflection-drawer-shell">
            <header className="cadence-reflection-drawer-head">
              <div>
                <p className="cadence-eyebrow">整理回看的标签</p>
                <h2 id="cadence-reflection-dimensions-title">管理维度</h2>
              </div>
              <button
                type="button"
                className="cadence-reflection-drawer-close"
                aria-label="关闭"
                onClick={requestCloseDimensions}
                disabled={dimensionBusy !== null}
              >
                ×
              </button>
            </header>
            <div className="cadence-reflection-drawer-body">
              <p className="cadence-reflection-lede">
                维度是你自己定义的标签，用来整理和回看。改名或删除维度，不会改动反思原文。
              </p>
              {notice && <p className="cadence-alert cadence-alert-success" role="status">{notice}</p>}
              <form className="cadence-reflection-new-dimension" onSubmit={(event) => void createDimension(event)}>
                <label htmlFor="cadence-reflection-new-dimension">新建维度</label>
                <div>
                  <input
                    id="cadence-reflection-new-dimension"
                    type="text"
                    value={newDimensionName}
                    placeholder="输入维度名"
                    onChange={(event) => setNewDimensionName(event.target.value)}
                    disabled={dimensionBusy !== null}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="cadence-button cadence-button-primary cadence-button-compact"
                    disabled={dimensionBusy !== null || !newDimensionName.trim()}
                  >
                    {dimensionBusy === 'create' ? '正在新建…' : '新建'}
                  </button>
                </div>
              </form>
              {dimensionError && <p className="cadence-alert" role="alert">{dimensionError}</p>}
              {dimensions.length === 0 ? (
                <p className="cadence-reflection-inline-hint cadence-reflection-no-dimensions">
                  还没有维度。在上方输入一个名字就能新建；不建维度也可以记录反思。
                </p>
              ) : (
                <ul className="cadence-reflection-dimension-list">
                  {dimensions.map((dimension) => (
                    <li key={dimension.id}>
                      {renamingDimensionId === dimension.id ? (
                        <div className="cadence-reflection-rename">
                          <label htmlFor={`cadence-rename-${dimension.id}`} className="cadence-visually-hidden">
                            重命名维度 {dimension.name}
                          </label>
                          <input
                            id={`cadence-rename-${dimension.id}`}
                            type="text"
                            value={renamingName}
                            onChange={(event) => setRenamingName(event.target.value)}
                            disabled={dimensionBusy !== null}
                            autoFocus
                          />
                          <div>
                            <button
                              type="button"
                              className="cadence-button cadence-button-primary cadence-button-compact"
                              onClick={() => void saveRenaming(dimension.id)}
                              disabled={dimensionBusy !== null || !renamingName.trim()}
                            >
                              {dimensionBusy === 'rename' ? '正在保存…' : '保存名称'}
                            </button>
                            <button
                              type="button"
                              className="cadence-button cadence-button-quiet"
                              onClick={() => {
                                setRenamingDimensionId(null);
                                setRenamingName('');
                                setDimensionError('');
                              }}
                              disabled={dimensionBusy !== null}
                            >
                              取消
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="cadence-reflection-dimension-name">
                            <strong>{dimension.name}</strong>
                            <span>{dimension.reflectionCount} 条反思</span>
                          </div>
                          {confirmingDimensionId === dimension.id ? (
                            <div className="cadence-reflection-delete-confirm" role="alertdialog" aria-label="确认删除维度">
                              <p>删除维度“{dimension.name}”？反思原文和其他维度不会删除。</p>
                              <div>
                                <button
                                  type="button"
                                  className="cadence-button cadence-button-primary cadence-button-compact"
                                  onClick={() => void deleteDimension(dimension.id)}
                                  disabled={dimensionBusy !== null}
                                >
                                  {dimensionBusy === 'delete' ? '正在删除…' : '确认删除维度'}
                                </button>
                                <button
                                  type="button"
                                  className="cadence-button cadence-button-quiet"
                                  onClick={() => setConfirmingDimensionId(null)}
                                  disabled={dimensionBusy !== null}
                                  autoFocus
                                >
                                  取消
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="cadence-reflection-dimension-actions">
                              <button
                                type="button"
                                className="cadence-button cadence-button-quiet"
                                onClick={() => beginRenaming(dimension)}
                                disabled={dimensionBusy !== null}
                                aria-label={`改名 ${dimension.name}`}
                              >
                                改名
                              </button>
                              <button
                                type="button"
                                className="cadence-button cadence-button-quiet"
                                onClick={() => {
                                  setConfirmingDimensionId(dimension.id);
                                  setRenamingDimensionId(null);
                                  setDimensionError('');
                                }}
                                disabled={dimensionBusy !== null}
                                aria-label={`删除 ${dimension.name}`}
                              >
                                删除
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </ReflectionDrawer>
      )}

      {reviewOpen && (
        <ReflectionDrawer
          labelledBy="cadence-review-title"
          width="editor"
          onClose={closeReview}
        >
          <ReflectionReview apiBase={apiBase} token={tokenRef} onClose={closeReview} />
        </ReflectionDrawer>
      )}
    </>
  );
}
