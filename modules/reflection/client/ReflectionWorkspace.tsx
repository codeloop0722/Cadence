import * as React from 'react';
import { apiRequest } from '../../../packages/web-client/src/api';
import { formatCadenceDate } from '../../../packages/web-client/src/format-date';
import { AnchorWorkspace } from './AnchorWorkspace';
import { listLabel } from './list-label';
import { ConfirmDialog } from './ConfirmDialog';
import { ReflectionDrawer } from './ReflectionDrawer';
import { ReflectionOverview } from './ReflectionOverview';
import { ReflectionReview } from './ReflectionReview';
import { ReflectionSearch } from './ReflectionSearch';
import {
  ArrowLeftIcon,
  ExternalLinkIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SlidersHorizontalIcon,
} from './ui-icons';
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
  return formatCadenceDate(value);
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
  const [anchorFiltersOpen, setAnchorFiltersOpen] = React.useState(false);
  const [overflowOpen, setOverflowOpen] = React.useState(false);

  const [editor, setEditor] = React.useState<EditorSession | null>(null);
  const [body, setBody] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [newNames, setNewNames] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState('');
  const [discardConfirm, setDiscardConfirm] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [detailReflection, setDetailReflection] = React.useState<ReflectionEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ReflectionEntry | null>(null);

  const [anchorSourceId, setAnchorSourceId] = React.useState<string | null>(null);
  const [focusAnchor, setFocusAnchor] = React.useState<{ id: string; nonce: number } | null>(null);
  const [pendingReflectionId, setPendingReflectionId] = React.useState<string | null>(null);
  const [anchorSubpageOpen, setAnchorSubpageOpen] = React.useState(false);
  const [anchorCreateRequest, setAnchorCreateRequest] = React.useState<{ reflectionId: string; nonce: number } | null>(null);
  const anchorCreateNonceRef = React.useRef(0);
  const writingAreaRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    const area = writingAreaRef.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.max(area.scrollHeight, 320)}px`;
  }, [body, editor]);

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
  const overflowRef = React.useRef<HTMLDivElement>(null);
  const overlayOpen = dimensionsOpen || reviewOpen || deleteTarget !== null || editor !== null || detailReflection !== null;
  const dirty = editor !== null && (
    body !== editor.initialBody
    || newNames.trim() !== ''
    || !sameIds(selectedIds, editor.initialDimensionIds)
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

  // 搜索定位等待未过滤列表，然后打开只读详情页。
  React.useEffect(() => {
    if (!pendingReflectionId || initialLoading || listLoading) return;
    const target = reflections.find((entry) => entry.id === pendingReflectionId);
    setPendingReflectionId(null);
    if (!target) {
      setListError('这条耳语已不在当前列表中，可能已被删除。');
      return;
    }
    openDetail(target);
  }, [pendingReflectionId, initialLoading, listLoading, reflections]);

  React.useEffect(() => {
    setAnchorFiltersOpen(false);
  }, [section]);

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

  function closeEditor() {
    setEditor(null);
    setBody('');
    setSelectedIds([]);
    setNewNames('');
    setFormError('');
    setDiscardConfirm(false);
  }

  function openCreate() {
    setNotice('');
    setListError('');
    setDetailReflection(null);
    setEditor({ mode: 'create', id: null, initialBody: '', initialDimensionIds: [] });
    setBody('');
    setSelectedIds([]);
    setNewNames('');
    setFormError('');
    setDiscardConfirm(false);
    setToolsOpen(false);
    setOverflowOpen(false);
  }

  function openEdit(entry: ReflectionEntry) {
    setNotice('');
    setListError('');
    const dimensionIds = entry.dimensions.map((dimension) => dimension.id);
    setEditor({
      mode: 'edit',
      id: entry.id,
      initialBody: entry.body,
      initialDimensionIds: dimensionIds,
    });
    setBody(entry.body);
    setSelectedIds(dimensionIds);
    setNewNames('');
    setFormError('');
    setDiscardConfirm(false);
    setToolsOpen(false);
    setOverflowOpen(false);
  }

  function openDetail(entry: ReflectionEntry) {
    setNotice('');
    setListError('');
    setEditor(null);
    setDetailReflection(entry);
    setDiscardConfirm(false);
    setToolsOpen(false);
    setOverflowOpen(false);
  }

  function requestCloseEditor() {
    if (submitting) return;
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

  async function saveReflection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || submitting) return;
    setFormError('');
    setNotice('');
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
    const changes = {
      body,
      dimensionIds: selectedIds,
      newDimensionNames: names,
    };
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
      setNotice(editor.mode === 'edit' ? '修改已保存。' : '这条耳语已保存。');
      const wasDetailEdit = detailReflection?.id === result.reflection.id;
      closeEditor();
      if (wasDetailEdit) setDetailReflection(result.reflection);
      const nextFilterId = filterId && !result.reflection.dimensions.some((dimension) => dimension.id === filterId)
        ? ''
        : filterId;
      if (nextFilterId !== filterId) setFilterId(nextFilterId);
      await refreshData(nextFilterId, archiveView);
    } catch (caught) {
      setFormError(messageOf(caught));
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteReflection() {
    if (!deleteTarget || deleting || submitting) return;
    const target = deleteTarget;
    setDeleting(true);
    setListError('');
    setNotice('');
    try {
      await apiRequest<{ deleted: true; id: string }>(
        apiBase,
        `${REFLECTION_API}/reflections/${encodeURIComponent(target.id)}`,
        { method: 'DELETE', token: tokenRef },
      );
      if (detailReflection?.id === target.id) setDetailReflection(null);
      if (editor?.id === target.id) closeEditor();
      setDeleteTarget(null);
      setNotice('这条耳语已删除。');
      await refreshData(filterId, archiveView);
    } catch (caught) {
      setDeleteTarget(null);
      setListError(messageOf(caught));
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
    setDetailReflection(null);
    setEditor(null);
    setArchiveView(archived ? 'archived' : 'active');
    setSection('reflections');
    setPendingReflectionId(reflectionId);
    void refreshData('', archived ? 'archived' : 'active');
  }

  function showAnchorsForReflection(reflectionId: string) {
    setNotice('');
    setListError('');
    setPendingReflectionId(null);
    setDetailReflection(null);
    setEditor(null);
    setAnchorSubpageOpen(false);
    setAnchorCreateRequest(null);
    setFocusAnchor(null);
    setAnchorSourceId(reflectionId);
    setSection('anchors');
  }

  function showAnchorFromSearch(anchorId: string) {
    setNotice('');
    setListError('');
    setPendingReflectionId(null);
    setDetailReflection(null);
    setEditor(null);
    setAnchorSubpageOpen(false);
    setAnchorCreateRequest(null);
    setAnchorSourceId(null);
    focusAnchorNonceRef.current += 1;
    setFocusAnchor({ id: anchorId, nonce: focusAnchorNonceRef.current });
    setSection('anchors');
  }

  function addAnchorForReflection(reflectionId: string) {
    setNotice('');
    setListError('');
    setPendingReflectionId(null);
    setDetailReflection(null);
    setEditor(null);
    setFocusAnchor(null);
    setAnchorSourceId(reflectionId);
    anchorCreateNonceRef.current += 1;
    setAnchorCreateRequest({ reflectionId, nonce: anchorCreateNonceRef.current });
    setSection('anchors');
  }

  function openAnchorCreate() {
    setNotice('');
    setListError('');
    setPendingReflectionId(null);
    setDetailReflection(null);
    setEditor(null);
    setFocusAnchor(null);
    setAnchorSourceId(null);
    anchorCreateNonceRef.current += 1;
    setAnchorCreateRequest({ reflectionId: '', nonce: anchorCreateNonceRef.current });
    setSection('anchors');
  }

  async function restoreArchivedById(id: string) {
    setListError('');
    setNotice('正在恢复…');
    try {
      const result = await apiRequest<{ reflection: ReflectionEntry }>(
        apiBase,
        `${REFLECTION_API}/reflections/${encodeURIComponent(id)}/archive`,
        { method: 'PATCH', token: tokenRef, body: { archived: false } },
      );
      setDetailReflection((current) => (current?.id === id ? result.reflection : current));
      setNotice('已恢复到日常列表。');
      await refreshData(filterId, archiveView);
    } catch (caught) {
      setNotice('');
      setListError(messageOf(caught));
    }
  }

  async function restoreReflectionFromDetail() {
    if (!detailReflection || archiveBusyId) return;
    const target = detailReflection;
    setArchiveBusyId(target.id);
    setListError('');
    setNotice('');
    try {
      await apiRequest<{ reflection: ReflectionEntry }>(
        apiBase,
        `${REFLECTION_API}/reflections/${encodeURIComponent(target.id)}/archive`,
        { method: 'PATCH', token: tokenRef, body: { archived: false } },
      );
      setDetailReflection(null);
      setArchiveView('active');
      setNotice('已恢复到日常列表。');
      await refreshData(filterId, 'active');
    } catch (caught) {
      setListError(messageOf(caught));
    } finally {
      setArchiveBusyId(null);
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
    setListError('');
    setNotice('');
    await refreshData(filterId, next);
  }

  function renderDeleteDialog() {
    if (!deleteTarget) return null;
    const boundCount = Math.max(
      deleteTarget.anchorCount,
      allAnchors.filter((anchor) => anchor.reflectionId === deleteTarget.id).length,
    );
    const blocked = boundCount > 0;
    return (
      <ConfirmDialog
        titleId="cadence-reflection-delete-title"
        title={blocked ? '这条耳语还不能删除' : '删除这条耳语？'}
        confirmLabel="确认删除耳语"
        busyLabel="正在删除…"
        busy={deleting}
        danger={!blocked}
        onConfirm={() => { void deleteReflection(); }}
        onCancel={() => { if (!deleting) setDeleteTarget(null); }}
        alternative={blocked ? {
          label: '去锚点页处理',
          onClick: () => {
            const id = deleteTarget.id;
            setDeleteTarget(null);
            showAnchorsForReflection(id);
          },
        } : null}
      >
        <p>
          {blocked
            ? `这条耳语还关联 ${boundCount} 个锚点，不能直接删除。请先到锚点页把它们移出或删除；也可以先归档这条耳语。`
            : '删除后无法找回。正文、维度和归档状态都会一起删除。'}
        </p>
      </ConfirmDialog>
    );
  }

  const handleAnchorSubpageOpenChange = React.useCallback((open: boolean) => {
    setAnchorSubpageOpen(open);
    if (open) setToolsOpen(false);
  }, []);

  const clearAnchorSource = React.useCallback(() => setAnchorSourceId(null), []);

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
      setNotice('维度已删除，耳语原文仍然保留。');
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
        <p>正在打开你的耳语记录…</p>
      </section>
    );
  }

  const filteredDimension = dimensions.find((dimension) => dimension.id === filterId);
  const visibleReflections = reflections.filter((entry) => withinReviewRange(entry.createdAt, range));
  const characterCount = [...body].length;
  const previewNewNames = splitNewNames(newNames).filter((name, index, list) => (
    list.findIndex((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase()) === index
  ));
  const detailAnchors = detailReflection
    ? allAnchors.filter((anchor) => anchor.reflectionId === detailReflection.id)
    : [];
  const rangeLabel = REVIEW_RANGES.find((option) => option.value === range)?.label ?? '';
  const hasReflectionFilters = filterId !== '' || range !== 'all' || archiveView === 'archived';

  function clearReflectionFilters() {
    setFilterId('');
    setRange('all');
    if (archiveView === 'archived') {
      setArchiveView('active');
      void refreshData('', 'active');
    } else {
      void refreshData('', archiveView);
    }
  }

  function switchSection(next: 'reflections' | 'anchors' | 'overview') {
    if (next === section) return;
    setNotice('');
    setListError('');
    setAnchorSourceId(null);
    setFocusAnchor(null);
    setPendingReflectionId(null);
    setAnchorCreateRequest(null);
    setAnchorSubpageOpen(false);
    setDetailReflection(null);
    setEditor(null);
    setToolsOpen(false);
    setAnchorFiltersOpen(false);
    setOverflowOpen(false);
    setSection(next);
    if (next === 'reflections') void refreshData(filterId, archiveView);
  }

  if (section === 'reflections' && detailReflection && !editor) {
    const detailMeta: React.ReactNode[] = [
      <span key="created">写下于 <time dateTime={detailReflection.createdAt}>{formatReflectionTime(detailReflection.createdAt)}</time></span>,
    ];
    if (detailReflection.updatedAt !== detailReflection.createdAt) {
      detailMeta.push(
        <span key="updated">编辑于 <time dateTime={detailReflection.updatedAt}>{formatReflectionTime(detailReflection.updatedAt)}</time></span>,
      );
    }
    if (
      detailReflection.archivedAt
      && detailReflection.archivedAt !== detailReflection.createdAt
      && detailReflection.archivedAt !== detailReflection.updatedAt
    ) {
      detailMeta.push(
        <span key="archived">归档于 <time dateTime={detailReflection.archivedAt}>{formatReflectionTime(detailReflection.archivedAt)}</time></span>,
      );
    } else if (detailReflection.archivedAt) {
      detailMeta.push(<span key="archived">已归档</span>);
    }
    return (
      <>
        <div className="cadence-reflection cadence-detail-view">
          <section
            className="cadence-reflection-reader cadence-detail-page"
            aria-labelledby="cadence-reflection-detail-title"
          >
            <header className="cadence-detail-bar">
              <h2 id="cadence-reflection-detail-title" className="cadence-visually-hidden">
                {detailReflection.archivedAt ? '已归档的耳语' : '耳语详情'}
              </h2>
              <button
                type="button"
                className="cadence-reader-back"
                onClick={() => setDetailReflection(null)}
              >
                <ArrowLeftIcon size={15} />
                <span>返回列表</span>
              </button>
              <div className="cadence-reader-actions">
                {detailReflection.archivedAt ? (
                  <button
                    type="button"
                    className="cadence-reader-edit"
                    onClick={() => void restoreReflectionFromDetail()}
                    disabled={archiveBusyId !== null}
                  >
                    {archiveBusyId === detailReflection.id ? '正在恢复…' : '恢复到当前列表'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="cadence-reader-edit"
                    onClick={() => openEdit(detailReflection)}
                  >
                    <PencilIcon size={14} />
                    <span>编辑</span>
                  </button>
                )}
              </div>
            </header>
            {notice && (
              <div className="cadence-alert cadence-alert-success cadence-reflection-notice" role="status">
                <span>{notice}</span>
              </div>
            )}
            {listError && (
              <div className="cadence-alert cadence-reflection-error" role="alert">
                <span>{listError}</span>
              </div>
            )}
            <article className="cadence-detail-article">
              <p className="cadence-reflection-detail-text">{detailReflection.body}</p>
            </article>
            <footer className="cadence-detail-foot">
              <div className="cadence-detail-meta" aria-label="耳语信息">
                {detailMeta}
                {detailReflection.dimensions.map((tag) => (
                  <span key={tag.id} className="cadence-detail-tag">#{tag.name}</span>
                ))}
              </div>
              <section className="cadence-detail-relations" aria-label="关联锚点">
                <div className="cadence-detail-relation-row">
                  {detailAnchors.length > 0 ? (
                    <div className="cadence-detail-anchor-chips">
                      {detailAnchors.map((anchor, index) => (
                        <button
                          key={anchor.id}
                          type="button"
                          className={`cadence-detail-anchor-chip ${anchorStatusClass(anchor.status)}`}
                          onClick={() => showAnchorFromSearch(anchor.id)}
                          title={excerpt(anchor.body, 80)}
                          aria-label={`查看锚点 ${index + 1}：${anchor.status}`}
                        >
                          <span className="cadence-detail-anchor-dot" aria-hidden="true" />
                          <span>锚点 {index + 1}</span>
                          <span className="cadence-detail-anchor-status">{anchor.status}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="cadence-source-unbound">未关联锚点</span>
                  )}
                  <div className="cadence-detail-relation-actions">
                    {!detailReflection.archivedAt && (
                      <button
                        type="button"
                        className="cadence-source-link"
                        onClick={() => addAnchorForReflection(detailReflection.id)}
                      >
                        <PlusIcon size={12} />
                        <span>添加锚点</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="cadence-source-link"
                      onClick={() => showAnchorsForReflection(detailReflection.id)}
                    >
                      <ExternalLinkIcon size={12} />
                      <span>在锚点页查看</span>
                    </button>
                  </div>
                </div>
              </section>
            </footer>
          </section>
        </div>
        {renderDeleteDialog()}
      </>
    );
  }

  if (section === 'reflections' && editor) {
    return (
      <>
        <div className="cadence-reflection cadence-detail-view">
          <section className="cadence-reflection-reader cadence-detail-page cadence-editor-page" aria-labelledby="cadence-reflection-editor-title">
            <form className="cadence-reflection-page-form cadence-editor-form" onSubmit={(event) => void saveReflection(event)}>
              <header className="cadence-detail-bar cadence-editor-bar">
                <h2 id="cadence-reflection-editor-title" className="cadence-visually-hidden">
                  {editor.mode === 'edit' ? '编辑这条耳语' : '写一条耳语'}
                </h2>
                <button
                  type="button"
                  className="cadence-reader-back"
                  onClick={requestCloseEditor}
                  disabled={submitting}
                >
                  <ArrowLeftIcon size={15} />
                  <span>{detailReflection ? '返回详情' : '返回列表'}</span>
                </button>
                <div className="cadence-reader-actions">
                  <button
                    type="submit"
                    className="cadence-reader-save"
                    disabled={
                      submitting
                      || discardConfirm
                      || !body.trim()
                      || characterCount > MAX_BODY_CHARS
                    }
                  >
                    {submitting ? '正在保存…' : editor.mode === 'edit' ? '保存修改' : '保存耳语'}
                  </button>
                </div>
              </header>
              <div className="cadence-editor-main">
                <label className="cadence-reflection-field cadence-editor-writing-field" htmlFor="cadence-reflection-body">
                  <span className="cadence-visually-hidden">正文</span>
                  <textarea
                    id="cadence-reflection-body"
                    value={body}
                    rows={1}
                    placeholder="写下一段耳语……"
                    ref={writingAreaRef}
                    onChange={(event) => setBody(event.target.value)}
                    aria-describedby="cadence-reflection-count"
                    autoFocus
                    disabled={submitting}
                  />
                </label>
                <p
                  id="cadence-reflection-count"
                  className={'cadence-reflection-count' + (characterCount > MAX_BODY_CHARS ? ' is-over' : '')}
                >
                  {characterCount} / {MAX_BODY_CHARS} 字
                </p>
                {formError && <p className="cadence-alert" role="alert">{formError}</p>}
                {discardConfirm && (
                  <div className="cadence-reflection-discard" role="alertdialog" aria-label="确认放弃修改">
                    <p>放弃未保存的修改？</p>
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
                        disabled={submitting}
                      >
                        放弃修改
                      </button>
                    </div>
                  </div>
                )}
                <div className="cadence-editor-options">
                  <fieldset className="cadence-reflection-dimensions">
                    <legend>维度</legend>
                    {dimensions.length > 0 ? (
                      <div className="cadence-reflection-chips">
                        {dimensions.map((dimension) => (
                          <label
                            key={dimension.id}
                            className={'cadence-reflection-chip' + (selectedIds.includes(dimension.id) ? ' is-selected' : '')}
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
                      <p className="cadence-reflection-inline-hint">还没有维度。</p>
                    )}
                  </fieldset>
                  <label className="cadence-reflection-field" htmlFor="cadence-reflection-new-names">
                    <span>新建维度</span>
                    <input
                      id="cadence-reflection-new-names"
                      type="text"
                      value={newNames}
                      placeholder="例如：成长、阅读"
                      onChange={(event) => setNewNames(event.target.value)}
                      aria-describedby="cadence-reflection-new-hint"
                      disabled={submitting}
                    />
                  </label>
                  <p id="cadence-reflection-new-hint" className="cadence-reflection-inline-hint">
                    逗号或顿号分隔。
                    {previewNewNames.length > 0 && ' 将使用：' + previewNewNames.join('、') + '。'}
                  </p>
                </div>
              </div>
              {editor.mode === 'edit' && editor.id && (
                <footer className="cadence-editor-foot">
                  <button
                    type="button"
                    className="cadence-button cadence-button-danger-quiet cadence-reflection-delete-trigger"
                    onClick={() => {
                      const target = reflections.find((entry) => entry.id === editor.id);
                      if (target) setDeleteTarget(target);
                    }}
                    disabled={submitting || archiveBusyId !== null || deleting}
                  >
                    删除耳语
                  </button>
                </footer>
              )}
            </form>
          </section>
        </div>
        {renderDeleteDialog()}
      </>
    );
  }

  if (section === 'reflections' && reviewOpen && !editor && !detailReflection) {
    return (
      <div className="cadence-reflection">
        <ReflectionReview apiBase={apiBase} token={tokenRef} onClose={closeReview} />
      </div>
    );
  }

  return (
    <>
      <div
        className={`cadence-reflection${section === 'overview' ? ' is-overview' : ''}`}
        aria-hidden={overlayOpen || undefined}
        inert={overlayOpen ? true : undefined}
      >
        {!(section === 'anchors' && anchorSubpageOpen) && (
          <>
        <header className="cadence-reflection-topbar">
          <nav className="cadence-reflection-tabs" role="tablist" aria-label="耳语、锚点与锚点追踪">
            <button
              type="button"
              role="tab"
              aria-selected={section === 'reflections'}
              className={section === 'reflections' ? 'is-active' : ''}
              onClick={() => switchSection('reflections')}
            >
              耳语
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
              锚点追踪
            </button>
          </nav>
          <div className="cadence-reflection-top-actions">
            {section === 'reflections' && (
              <button
                ref={writeButtonRef}
                type="button"
                className="cadence-button cadence-button-primary cadence-reflection-write"
                onClick={openCreate}
                disabled={listLoading}
              >
                <PlusIcon size={14} />
                <span>写一条耳语</span>
              </button>
            )}
            {section === 'anchors' && (
              <button
                type="button"
                className="cadence-button cadence-button-primary cadence-reflection-write"
                onClick={openAnchorCreate}
                disabled={listLoading}
              >
                <PlusIcon size={14} />
                <span>添加锚点</span>
              </button>
            )}
            {section === 'reflections' && (
              <button
                type="button"
                className="cadence-reflection-tool-toggle"
                aria-expanded={toolsOpen}
                aria-controls="cadence-reflection-tools"
                onClick={() => setToolsOpen((open) => !open)}
              >
                <SlidersHorizontalIcon size={14} />
                <span>筛选</span>
              </button>
            )}
            {section === 'anchors' && (
              <>
                <button
                  type="button"
                  className="cadence-reflection-tool-toggle"
                  aria-expanded={anchorFiltersOpen}
                  aria-controls="cadence-anchor-filters"
                  onClick={() => setAnchorFiltersOpen((open) => !open)}
                >
                  <SlidersHorizontalIcon size={14} />
                  <span>筛选</span>
                </button>
                <button
                  type="button"
                  className="cadence-reflection-tool-toggle"
                  aria-expanded={toolsOpen}
                  aria-controls="cadence-reflection-tools"
                  onClick={() => setToolsOpen((open) => !open)}
                >
                  <SearchIcon size={14} />
                  <span>搜索</span>
                </button>
              </>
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
                <MoreHorizontalIcon size={18} />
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

        {section === 'reflections' && hasReflectionFilters && (
          <div className="cadence-active-filters" aria-label="当前筛选">
            {archiveView === 'archived' && (
              <button type="button" onClick={() => void switchArchiveView('active')} disabled={listLoading}>
                已归档 <span aria-hidden="true">×</span>
              </button>
            )}
            {filteredDimension && (
              <button type="button" onClick={() => void chooseFilter('')} disabled={listLoading}>
                {filteredDimension.name} <span aria-hidden="true">×</span>
              </button>
            )}
            {range !== 'all' && (
              <button type="button" onClick={() => setRange('all')}>
                {rangeLabel} <span aria-hidden="true">×</span>
              </button>
            )}
            <button type="button" className="cadence-active-filters-clear" onClick={clearReflectionFilters} disabled={listLoading}>
              清除
            </button>
          </div>
        )}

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
                  <div className="cadence-segmented cadence-list-view cadence-reflection-view-switch" role="group" aria-label="查看当前或已归档的耳语">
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
                  {(filterId !== '' || range !== 'all' || archiveView === 'archived') && (
                    <button
                      type="button"
                      className="cadence-button cadence-button-quiet cadence-button-compact cadence-clear-filters"
                      onClick={clearReflectionFilters}
                      disabled={listLoading}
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
          </>
        )}
        {section === 'overview' ? (
          <ReflectionOverview apiBase={apiBase} token={tokenRef} />
        ) : section === 'anchors' ? (
          <AnchorWorkspace
            apiBase={apiBase}
            token={tokenRef}
            sourceReflectionId={anchorSourceId}
            onClearSourceFilter={clearAnchorSource}
            onViewReflection={showReflectionTarget}
            focusAnchor={focusAnchor}
            createAnchorRequest={anchorCreateRequest}
            filtersOpen={anchorFiltersOpen}
            onFiltersOpenChange={setAnchorFiltersOpen}
            onSubpageOpenChange={handleAnchorSubpageOpenChange}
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
              <p className="cadence-archive-view-note" role="note">已归档的耳语。</p>
            )}

            <section className="cadence-reflection-timeline" aria-label="耳语列表" aria-busy={listLoading}>
              {visibleReflections.length > 0 ? (
                <ol className="cadence-reflection-entries">
                  {visibleReflections.map((entry) => (
                    <li key={entry.id}>
                      <article
                        className="cadence-reflection-entry"
                        aria-labelledby={`cadence-reflection-${entry.id}`}
                      >
                        <div className="cadence-list-topline">
                          <time className="cadence-list-time" dateTime={entry.createdAt}>
                            {formatReflectionTime(entry.createdAt)}
                          </time>
                          {entry.dimensions.map((tag) => (
                            <span key={tag.id} className="cadence-list-tag">{tag.name}</span>
                          ))}
                          {entry.anchorCount > 0 && (
                            <span className="cadence-list-anchor-count" aria-label={anchorSummary(entry)}>
                              锚点 {entry.anchorCount}
                            </span>
                          )}
                          <details className="cadence-card-menu">
                            <summary aria-label={`更多操作：${excerpt(entry.body, 24)}`}>
                              <MoreHorizontalIcon size={18} />
                            </summary>
                            <div className="cadence-overflow-menu" role="menu">
                              <button
                                type="button"
                                role="menuitem"
                                onClick={(event) => {
                                  event.currentTarget.closest('details')?.removeAttribute('open');
                                  openDetail(entry);
                                }}
                                disabled={listLoading}
                              >
                                查看详情
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={(event) => {
                                  event.currentTarget.closest('details')?.removeAttribute('open');
                                  openEdit(entry);
                                }}
                                disabled={listLoading || archiveBusyId !== null}
                              >
                                编辑
                              </button>
                              {archiveView === 'active' ? (
                                <>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(event) => {
                                      event.currentTarget.closest('details')?.removeAttribute('open');
                                      addAnchorForReflection(entry.id);
                                    }}
                                    disabled={listLoading}
                                  >
                                    添加锚点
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
                                </>
                              ) : (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={(event) => {
                                    event.currentTarget.closest('details')?.removeAttribute('open');
                                    void changeReflectionArchive(entry, false);
                                  }}
                                  disabled={listLoading || archiveBusyId !== null}
                                >
                                  {archiveBusyId === entry.id ? '正在恢复…' : '恢复到日常列表'}
                                </button>
                              )}
                              <button
                                type="button"
                                role="menuitem"
                                onClick={(event) => {
                                  event.currentTarget.closest('details')?.removeAttribute('open');
                                  showAnchorsForReflection(entry.id);
                                }}
                                disabled={listLoading}
                              >
                                查看锚点
                              </button>
                            </div>
                          </details>
                        </div>
                        <h3 id={`cadence-reflection-${entry.id}`} className="cadence-list-item-label">
                          <button
                            type="button"
                            className="cadence-list-open"
                            aria-label={`查看详情：${listLabel(entry.body)}`}
                            onClick={() => openDetail(entry)}
                            disabled={listLoading}
                          >
                            {listLabel(entry.body)}
                          </button>
                        </h3>
                      </article>
                    </li>
                  ))}
                </ol>
              ) : !listLoading && !listError ? (
                <div className="cadence-reflection-empty">
                  <p>
                    {range !== 'all'
                      ? `这个时间范围内没有${archiveView === 'archived' ? '已归档的' : ''}耳语。`
                      : archiveView === 'archived'
                        ? filteredDimension
                          ? `维度“${filteredDimension.name}”下没有已归档的耳语。`
                          : '还没有已归档的耳语。'
                        : filteredDimension
                          ? `维度“${filteredDimension.name}”下没有耳语。`
                          : '还没有耳语。'}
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
                  还没有维度。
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
                          </div>
                          {confirmingDimensionId === dimension.id ? (
                            <div className="cadence-reflection-delete-confirm" role="alertdialog" aria-label="确认删除维度">
                              <p>删除维度“{dimension.name}”？耳语原文不会受影响。</p>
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

      {renderDeleteDialog()}
    </>
  );
}
