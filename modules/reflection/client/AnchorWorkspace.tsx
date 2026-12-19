import * as React from 'react';
import { apiRequest } from '../../../packages/web-client/src/api';
import { formatCadenceDate } from '../../../packages/web-client/src/format-date';
import { listLabel } from './list-label';
import { ConfirmDialog } from './ConfirmDialog';
import { ReflectionDrawer } from './ReflectionDrawer';
import {
  ArrowLeftIcon,
  CloseIcon,
  ExternalLinkIcon,
  HistoryIcon,
  MoreHorizontalIcon,
  PencilIcon,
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
const MAX_ANCHOR_CHARS = 10_000;
const UNBOUND_FILTER = '__unbound__';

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

interface AnchorVersion {
  versionNo: number;
  body: string;
  createdAt: string;
  current: boolean;
}

interface AnchorDetail {
  anchor: AnchorEntry;
  versions: AnchorVersion[];
}

interface AnchorEditorSession {
  mode: 'create' | 'edit';
  id: string | null;
  initialReflectionId: string | null;
  reflectionId: string | null;
  initialBody: string;
  boundReflection: AnchorReflection | null;
  original: AnchorEntry | null;
  versionNo: number | null;
}

interface AnchorWorkspaceProps {
  apiBase: string;
  token: string | null;
  sourceReflectionId?: string | null;
  onClearSourceFilter?: () => void;
  onViewReflection: (reflectionId: string, archived?: boolean) => void;
  focusAnchor?: { id: string; nonce: number } | null;
  createAnchorRequest?: { reflectionId: string; nonce: number } | null;
  filtersOpen?: boolean;
  onFiltersOpenChange?: (open: boolean) => void;
  onSubpageOpenChange?: (open: boolean) => void;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '这次操作没有完成，请重试。';
}

function formatAnchorTime(value: string): string {
  return formatCadenceDate(value);
}

function excerpt(body: string, length = 42): string {
  const singleLine = body.replace(/\s+/g, ' ').trim();
  return singleLine.length > length ? `${singleLine.slice(0, length)}…` : singleLine;
}

/**
 * P3.5 anchor workspace. Anchors may be bound to at most one reflection or
 * exist unbound. All management happens here; moving an anchor never changes
 * the reflection text, and editing its body appends a read-only version.
 */
export function AnchorWorkspace({
  apiBase,
  token,
  sourceReflectionId = null,
  onClearSourceFilter = undefined,
  onViewReflection,
  focusAnchor = null,
  createAnchorRequest = null,
  filtersOpen = false,
  onFiltersOpenChange = undefined,
  onSubpageOpenChange = undefined,
}: AnchorWorkspaceProps) {
  const [anchors, setAnchors] = React.useState<AnchorEntry[]>([]);
  const [reflections, setReflections] = React.useState<AnchorReflection[]>([]);
  const [initialLoading, setInitialLoading] = React.useState(true);
  const [listLoading, setListLoading] = React.useState(false);
  const [listError, setListError] = React.useState('');
  const [notice, setNoticeText] = React.useState('');
  const [noticeUndo, setNoticeUndo] = React.useState<(() => void) | null>(null);
  const [archiveView, setArchiveView] = React.useState<'active' | 'archived'>('active');
  const [range, setRange] = React.useState<ReviewRange>('all');
  const [statusFilter, setStatusFilter] = React.useState<'all' | AnchorStatus>('all');
  const [archiveBusyId, setArchiveBusyId] = React.useState<string | null>(null);
  const [originFilter, setOriginFilter] = React.useState<string>(sourceReflectionId ?? 'all');
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [statusBusyId, setStatusBusyId] = React.useState<string | null>(null);
  const [editor, setEditor] = React.useState<AnchorEditorSession | null>(null);
  const [body, setBody] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState('');
  const [discardConfirm, setDiscardConfirm] = React.useState(false);
  const [detailAnchor, setDetailAnchor] = React.useState<AnchorEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<AnchorEntry | null>(null);
  const [history, setHistory] = React.useState<AnchorVersion[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [historyError, setHistoryError] = React.useState('');
  const [historyOpen, setHistoryOpen] = React.useState(false);

  const historyRequestRef = React.useRef(0);
  const noticeTimerRef = React.useRef<number | null>(null);
  const handledFocusNonceRef = React.useRef(0);
  const handledCreateNonceRef = React.useRef(0);
  const writingAreaRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    const area = writingAreaRef.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.max(area.scrollHeight, 320)}px`;
  }, [body, editor]);
  const tokenRef = token;
  const dirty = editor !== null && (
    body !== editor.initialBody
    || editor.reflectionId !== editor.initialReflectionId
  );

    function setNotice(message: string, undo: (() => void) | null = null) {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNoticeText(message);
    setNoticeUndo(undo);
    if (message) {
      noticeTimerRef.current = window.setTimeout(() => {
        setNoticeText('');
        setNoticeUndo(null);
        noticeTimerRef.current = null;
      }, undo ? 9000 : 4500);
    }
  }

  const readAnchors = React.useCallback(async (archived: 'active' | 'archived' = 'active'): Promise<AnchorEntry[]> => {
    const query = archived === 'archived' ? '?archived=true' : '';
    const result = await apiRequest<{ anchors: AnchorEntry[] }>(
      apiBase,
      `${REFLECTION_API}/anchors${query}`,
      { token: tokenRef },
    );
    return result.anchors;
  }, [apiBase, tokenRef]);

  const readReflectionsForBinding = React.useCallback(async (): Promise<AnchorReflection[]> => {
    const [active, archived] = await Promise.all([
      apiRequest<{ reflections: AnchorReflection[] }>(apiBase, `${REFLECTION_API}/reflections`, { token: tokenRef }),
      apiRequest<{ reflections: AnchorReflection[] }>(apiBase, `${REFLECTION_API}/reflections?archived=true`, { token: tokenRef }),
    ]);
    return [...active.reflections, ...archived.reflections];
  }, [apiBase, tokenRef]);

  React.useEffect(() => {
    setOriginFilter(sourceReflectionId ?? 'all');
  }, [sourceReflectionId]);

  React.useEffect(() => {
    let current = true;
    if (!tokenRef) {
      setListError('登录状态已失效，请重新登录。');
      setInitialLoading(false);
      return () => { current = false; };
    }
    setInitialLoading(true);
    void Promise.all([readAnchors(), readReflectionsForBinding()])
      .then(([nextAnchors, nextReflections]) => {
        if (!current) return;
        setAnchors(nextAnchors);
        setReflections(nextReflections);
        setListError('');
      })
      .catch((caught: unknown) => {
        if (current) setListError(messageOf(caught));
      })
      .finally(() => {
        if (current) setInitialLoading(false);
      });
    return () => { current = false; };
  }, [readAnchors, readReflectionsForBinding, tokenRef]);

  React.useEffect(() => () => {
    historyRequestRef.current += 1;
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
  }, []);

  React.useEffect(() => {
    onSubpageOpenChange?.(editor !== null || detailAnchor !== null);
  }, [editor, detailAnchor, onSubpageOpenChange]);

  React.useEffect(() => {
    if (!createAnchorRequest || handledCreateNonceRef.current === createAnchorRequest.nonce || initialLoading) return;
    handledCreateNonceRef.current = createAnchorRequest.nonce;
      openCreate(createAnchorRequest.reflectionId || null);
  }, [createAnchorRequest, initialLoading]);

  // 搜索定位选中锚点后打开只读详情页；若本地筛选隐藏它，先放宽筛选。
  React.useEffect(() => {
    if (!focusAnchor || handledFocusNonceRef.current === focusAnchor.nonce || initialLoading || listLoading) return;
    if (archiveView !== 'active') {
      setArchiveView('active');
      void refreshData('active');
      return;
    }
    const target = anchors.find((item) => item.id === focusAnchor.id);
    if (!target) return;
    const originVisible = originFilter === 'all'
      || (originFilter === UNBOUND_FILTER
        ? target.reflectionId === null
        : target.reflectionId === originFilter);
    const filtersVisible = originVisible
      && withinReviewRange(target.createdAt, range)
      && (statusFilter === 'all' || target.status === statusFilter);
    if (!filtersVisible) {
      if (!originVisible) setOriginFilter('all');
      if (!withinReviewRange(target.createdAt, range)) setRange('all');
      if (statusFilter !== 'all' && target.status !== statusFilter) setStatusFilter('all');
      return;
    }
    handledFocusNonceRef.current = focusAnchor.nonce;
    openDetail(target);
  }, [anchors, archiveView, focusAnchor, initialLoading, listLoading, originFilter, range, statusFilter]);

  async function refreshData(nextArchiveView: 'active' | 'archived' = archiveView): Promise<AnchorEntry[] | null> {
    setListLoading(true);
    try {
      const [nextAnchors, nextReflections] = await Promise.all([
        readAnchors(nextArchiveView),
        readReflectionsForBinding(),
      ]);
      setAnchors(nextAnchors);
      setReflections(nextReflections);
      setListError('');
      return nextAnchors;
    } catch (caught) {
      setListError(messageOf(caught));
      return null;
    } finally {
      setListLoading(false);
    }
  }

  async function switchArchiveView(next: 'active' | 'archived') {
    if (next === archiveView || listLoading) return;
    setArchiveView(next);
    setNotice('');
    await refreshData(next);
  }

  async function restoreAnchorById(id: string) {
    setArchiveBusyId(id);
    setListError('');
    try {
      const result = await apiRequest<{ anchor: AnchorEntry }>(
        apiBase,
        `${REFLECTION_API}/anchors/${encodeURIComponent(id)}`,
        { method: 'PATCH', token: tokenRef, body: { archived: false } },
      );
      setDetailAnchor((current) => (current?.id === id ? result.anchor : current));
      setNotice('锚点已恢复到当前列表；状态、版本和来源都没有变化。');
      await refreshData(archiveView);
    } catch (caught) {
      setListError(messageOf(caught));
    } finally {
      setArchiveBusyId(null);
    }
  }

  async function restoreAnchorFromDetail() {
    if (!detailAnchor || archiveBusyId) return;
    const target = detailAnchor;
    setArchiveBusyId(target.id);
    setListError('');
    setNotice('');
    try {
      await apiRequest<{ anchor: AnchorEntry }>(
        apiBase,
        `${REFLECTION_API}/anchors/${encodeURIComponent(target.id)}`,
        { method: 'PATCH', token: tokenRef, body: { archived: false } },
      );
      setDetailAnchor(null);
      setArchiveView('active');
      setNotice('锚点已恢复到当前列表；状态、版本和来源都没有变化。');
      await refreshData('active');
    } catch (caught) {
      setListError(messageOf(caught));
    } finally {
      setArchiveBusyId(null);
    }
  }

  async function changeAnchorArchive(anchor: AnchorEntry, archived: boolean) {
    if (archiveBusyId !== null) return;
    setArchiveBusyId(anchor.id);
    setListError('');
    try {
      await apiRequest<{ anchor: AnchorEntry }>(
        apiBase,
        `${REFLECTION_API}/anchors/${encodeURIComponent(anchor.id)}`,
        { method: 'PATCH', token: tokenRef, body: { archived } },
      );
      setAnchors((current) => current.filter((item) => item.id !== anchor.id));
      if (archived) {
        setNotice(
          '已归档，可在“已归档”里恢复。',
          () => { void restoreAnchorById(anchor.id); },
        );
      } else {
        setNotice('锚点已恢复到当前列表。');
      }
      await refreshData(archiveView);
    } catch (caught) {
      setListError(messageOf(caught));
    } finally {
      setArchiveBusyId(null);
    }
  }

  function closeEditor() {
    historyRequestRef.current += 1;
    setEditor(null);
    setHistoryOpen(false);
    setBody('');
    setFormError('');
    setDiscardConfirm(false);
    setHistory([]);
    setHistoryError('');
    setHistoryLoading(false);
  }

  function openDetail(anchor: AnchorEntry) {
    setNotice('');
    setListError('');
    setEditor(null);
    setDetailAnchor(anchor);
    setDiscardConfirm(false);
    onFiltersOpenChange?.(false);
    setHistory([]);
    setHistoryError('');
    setHistoryOpen(false);
  }

  function openCreate(prefillReflectionId?: string | null) {
    setNotice('');
    setListError('');
    setDetailAnchor(null);
    onFiltersOpenChange?.(false);
    const defaultReflectionId = prefillReflectionId !== undefined
      ? prefillReflectionId
      : (originFilter !== 'all' && originFilter !== UNBOUND_FILTER ? originFilter : null);
    const defaultBoundReflection = defaultReflectionId
      ? reflections.find((item) => item.id === defaultReflectionId) ?? null
      : null;
    setEditor({
      mode: 'create',
      id: null,
      initialReflectionId: defaultReflectionId,
      reflectionId: defaultReflectionId,
      initialBody: '',
      boundReflection: defaultBoundReflection,
      original: null,
      versionNo: null,
    });
    setBody('');
    setFormError('');
    setDiscardConfirm(false);
    setHistory([]);
    setHistoryError('');
    setHistoryLoading(false);
    setHistoryOpen(false);
  }

  async function loadHistory(id: string) {
    const requestId = ++historyRequestRef.current;
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const result = await apiRequest<AnchorDetail>(
        apiBase,
        `${REFLECTION_API}/anchors/${encodeURIComponent(id)}`,
        { token: tokenRef },
      );
      if (requestId === historyRequestRef.current) {
        setHistory(result.versions);
      }
    } catch (caught) {
      if (requestId === historyRequestRef.current) setHistoryError(messageOf(caught));
    } finally {
      if (requestId === historyRequestRef.current) setHistoryLoading(false);
    }
  }

  function openEdit(anchor: AnchorEntry) {
    setNotice('');
    setListError('');
    onFiltersOpenChange?.(false);
    setEditor({
      mode: 'edit',
      id: anchor.id,
      initialReflectionId: anchor.reflectionId,
      reflectionId: anchor.reflectionId,
      initialBody: anchor.body,
      boundReflection: anchor.reflection,
      original: anchor,
      versionNo: anchor.versionNo,
    });
    setBody(anchor.body);
    setFormError('');
    setDiscardConfirm(false);
    setHistory([]);
    setHistoryError('');
    setHistoryOpen(false);
  }

  function openHistory() {
    if (!detailAnchor) return;
    setHistoryOpen(true);
    void loadHistory(detailAnchor.id);
  }

  function requestCloseEditor() {
    if (saving || deletingId !== null) return;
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

  function changeBinding(nextId: string) {
    const nextReflectionId = nextId === '' ? null : nextId;
    const selected = nextReflectionId
      ? reflections.find((item) => item.id === nextReflectionId) ?? null
      : null;
    setFormError('');
    setEditor((current) => current ? {
      ...current,
      reflectionId: nextReflectionId,
      boundReflection: selected,
    } : current);
  }

  async function saveAnchor(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || saving || deletingId !== null) return;
    setFormError('');
    setNotice('');
    const characterCount = [...body].length;
    if (!body.trim()) {
      setFormError('先写下一点你想守住的方向。');
      return;
    }
    if (characterCount > MAX_ANCHOR_CHARS) {
      setFormError(`锚点正文已有 ${characterCount} 个字符，请精简到 ${MAX_ANCHOR_CHARS} 个以内。`);
      return;
    }
    const bodyChanged = body !== editor.initialBody;
    const bindingChanged = editor.reflectionId !== editor.initialReflectionId;
    if (editor.mode === 'edit' && !bodyChanged && !bindingChanged) {
      setFormError('没有可保存的修改。');
      return;
    }
    setSaving(true);
    try {
      if (editor.mode === 'edit' && editor.id) {
        const payload: {
          body?: string;
          reflectionId?: string | null;
          fromReflectionId?: string | null;
        } = {};
        if (bodyChanged) payload.body = body;
        if (bindingChanged) {
          payload.reflectionId = editor.reflectionId;
          payload.fromReflectionId = editor.initialReflectionId;
        }
        const result = await apiRequest<{ anchor: AnchorEntry }>(
          apiBase,
          `${REFLECTION_API}/anchors/${encodeURIComponent(editor.id)}`,
          { method: 'PATCH', token: tokenRef, body: payload },
        );
        if (bodyChanged) {
          setNotice(`已保存为第 ${result.anchor.versionNo} 版${bindingChanged ? '，归属也已更新' : ''}。`);
        } else if (result.anchor.reflectionId === null) {
          setNotice('已改为未关联耳语。');
        } else {
          setNotice('已更新所属耳语。');
        }
      } else {
        const result = await apiRequest<{ anchor: AnchorEntry }>(
          apiBase,
          `${REFLECTION_API}/anchors`,
          {
            method: 'POST',
            token: tokenRef,
            body: { body, reflectionId: editor.reflectionId },
          },
        );
        setNotice(
          result.anchor.reflectionId === null
            ? '锚点已创建，暂未关联耳语。'
            : '锚点已创建并绑定到所选耳语。',
        );
      }
      const savedId = editor.id;
      const wasDetailEdit = detailAnchor?.id === savedId;
      closeEditor();
      const freshAnchors = await refreshData();
      if (wasDetailEdit && savedId) {
        setDetailAnchor(freshAnchors?.find((item) => item.id === savedId) ?? null);
      }
    } catch (caught) {
      setFormError(messageOf(caught));
    } finally {
      setSaving(false);
    }
  }

  async function deleteAnchor() {
    if (!deleteTarget || deletingId) return;
    const target = deleteTarget;
    setDeletingId(target.id);
    setListError('');
    setNotice('');
    try {
      await apiRequest<{ deleted: true; id: string }>(
        apiBase,
        `${REFLECTION_API}/anchors/${encodeURIComponent(target.id)}`,
        { method: 'DELETE', token: tokenRef },
      );
      if (editor?.id === target.id) closeEditor();
      if (detailAnchor?.id === target.id) {
        setDetailAnchor(null);
        setHistoryOpen(false);
      }
      setDeleteTarget(null);
      setNotice('锚点及其全部版本历史已删除；耳语原文和其他锚点都还在。');
      await refreshData();
    } catch (caught) {
      setDeleteTarget(null);
      setListError(messageOf(caught));
    } finally {
      setDeletingId(null);
    }
  }

  async function changeAnchorStatus(anchor: AnchorEntry, nextStatus: AnchorStatus) {
    if (statusBusyId || nextStatus === anchor.status) return;
    setStatusBusyId(anchor.id);
    setListError('');
    setNotice('');
    try {
      const result = await apiRequest<{ anchor: AnchorEntry }>(
        apiBase,
        `${REFLECTION_API}/anchors/${encodeURIComponent(anchor.id)}/status`,
        { method: 'PATCH', token: tokenRef, body: { status: nextStatus } },
      );
      setAnchors((current) => current.map((item) => (
        item.id === result.anchor.id ? result.anchor : item
      )));
      setDetailAnchor((current) => (current?.id === result.anchor.id ? result.anchor : current));
      setNotice(`锚点状态已改为“${result.anchor.status}”。`);
    } catch (caught) {
      setListError(messageOf(caught));
    } finally {
      setStatusBusyId(null);
    }
  }

  function viewSourceFromEditor() {
    if (!editor || !editor.reflectionId || saving) return;
    if (dirty) {
      setFormError('有尚未保存的修改。请先保存，或取消并关闭，再查看这条耳语。');
      return;
    }
    const reflectionId = editor.reflectionId;
    const archived = Boolean(editor.boundReflection?.archivedAt);
    closeEditor();
    onViewReflection(reflectionId, archived);
  }

  function renderDeleteDialog() {
    if (!deleteTarget) return null;
    return (
      <ConfirmDialog
        titleId="cadence-anchor-delete-title"
        title="删除这个锚点？"
        confirmLabel="确认删除锚点"
        busyLabel="正在删除…"
        busy={deletingId !== null}
        danger
        onConfirm={() => { void deleteAnchor(); }}
        onCancel={() => { if (deletingId === null) setDeleteTarget(null); }}
      >
        <p>
          全部 {deleteTarget.versionNo} 个版本都会永久删除，无法找回。
          {deleteTarget.reflection ? ' 所属耳语不会被删除。' : ''}
        </p>
      </ConfirmDialog>
    );
  }

  if (initialLoading) {
    return (
      <section className="cadence-card cadence-reflection-loading" role="status">
        <span className="cadence-spinner" aria-hidden="true" />
        <p>正在打开你的锚点…</p>
      </section>
    );
  }

  const characterCount = [...body].length;
  const scopedAnchors = anchors.filter((anchor) => (
    withinReviewRange(anchor.createdAt, range)
    && (statusFilter === 'all' || anchor.status === statusFilter)
  ));
  const unboundCount = scopedAnchors.filter((anchor) => anchor.reflectionId === null).length;
  const sourceFilters = reflections.filter((reflection) => (
    reflection.id === originFilter
    || reflection.id === sourceReflectionId
    || anchors.some((anchor) => anchor.reflectionId === reflection.id)
  ));
  const activeSourceReflection = originFilter !== 'all' && originFilter !== UNBOUND_FILTER
    ? reflections.find((item) => item.id === originFilter) ?? null
    : null;
  const hasUnknownSourceFilter = originFilter !== 'all'
    && originFilter !== UNBOUND_FILTER
    && !activeSourceReflection;
  const visibleAnchors = originFilter === 'all'
    ? scopedAnchors
    : originFilter === UNBOUND_FILTER
      ? scopedAnchors.filter((anchor) => anchor.reflectionId === null)
      : scopedAnchors.filter((anchor) => anchor.reflectionId === originFilter);
  const filtersActive = originFilter !== 'all' || range !== 'all' || statusFilter !== 'all';
  const hasAnchorFilters = filtersActive || archiveView === 'archived';
  const anchorRangeLabel = REVIEW_RANGES.find((option) => option.value === range)?.label ?? '';
  const bindingChanged = editor !== null && editor.reflectionId !== editor.initialReflectionId;

  function clearAnchorFilters() {
    if (originFilter !== 'all') {
      setOriginFilter('all');
      onClearSourceFilter?.();
    }
    setRange('all');
    setStatusFilter('all');
    if (archiveView === 'archived') void switchArchiveView('active');
  }

  let rebindNote = '';
  if (editor && editor.mode === 'edit' && bindingChanged) {
    const oldReflection = reflections.find((item) => item.id === editor.initialReflectionId) ?? null;
    const fromLabel = editor.initialReflectionId
      ? `「${excerpt(oldReflection?.body ?? '原耳语', 24)}」`
      : '未关联耳语';
    const toLabel = editor.reflectionId
      ? `「${excerpt(editor.boundReflection?.body ?? '所选耳语', 24)}」`
      : '未关联耳语';
    rebindNote = editor.reflectionId === null
      ? `保存后：${fromLabel} → 未关联耳语。`
      : `保存后：${fromLabel} → ${toLabel}。`;
  }

  if (detailAnchor && !editor) {
    const detailMeta: React.ReactNode[] = [
      <span key="created">写下于 <time dateTime={detailAnchor.createdAt}>{formatAnchorTime(detailAnchor.createdAt)}</time></span>,
    ];
    if (detailAnchor.updatedAt !== detailAnchor.createdAt) {
      detailMeta.push(
        <span key="updated">编辑于 <time dateTime={detailAnchor.updatedAt}>{formatAnchorTime(detailAnchor.updatedAt)}</time></span>,
      );
    }
    if (
      detailAnchor.statusChangedAt
      && detailAnchor.statusChangedAt !== detailAnchor.createdAt
      && detailAnchor.statusChangedAt !== detailAnchor.updatedAt
    ) {
      detailMeta.push(
        <span key="status">状态更新于 <time dateTime={detailAnchor.statusChangedAt}>{formatAnchorTime(detailAnchor.statusChangedAt)}</time></span>,
      );
    }
    if (detailAnchor.archivedAt) {
      detailMeta.push(<span key="archived">已归档</span>);
    }
    if (detailAnchor.versionNo > 1) {
      detailMeta.push(<span key="version">第 {detailAnchor.versionNo} 版</span>);
    }
    return (
      <>
        <div className="cadence-anchor-workspace cadence-detail-view">
          <section className="cadence-anchor-reader cadence-detail-page" aria-labelledby="cadence-anchor-detail-title">
            <header className="cadence-detail-bar">
              <h2 id="cadence-anchor-detail-title" className="cadence-visually-hidden">
                {detailAnchor.archivedAt ? '已归档的锚点' : '锚点详情'}
              </h2>
              <button
                type="button"
                className="cadence-reader-back"
                onClick={() => setDetailAnchor(null)}
              >
                <ArrowLeftIcon size={15} />
                <span>返回列表</span>
              </button>
              <div className="cadence-reader-actions">
                <label className={'cadence-anchor-status-select cadence-reader-status ' + anchorStatusClass(detailAnchor.status)}>
                  <span className="cadence-visually-hidden">状态</span>
                  <select
                    value={detailAnchor.status}
                    onChange={(event) => void changeAnchorStatus(detailAnchor, event.target.value as AnchorStatus)}
                    disabled={listLoading || deletingId !== null || statusBusyId !== null}
                    aria-label="更改这个锚点的状态"
                    aria-busy={statusBusyId === detailAnchor.id}
                  >
                    {ANCHOR_STATUSES.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </label>
                {detailAnchor.archivedAt ? (
                  <button
                    type="button"
                    className="cadence-reader-edit"
                    onClick={() => void restoreAnchorFromDetail()}
                    disabled={archiveBusyId !== null}
                  >
                    {archiveBusyId === detailAnchor.id ? '正在恢复…' : '恢复到当前列表'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="cadence-reader-edit"
                    onClick={() => openEdit(detailAnchor)}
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
              <p className="cadence-reflection-detail-text">{detailAnchor.body}</p>
            </article>
            <footer className="cadence-detail-foot">
              <div className="cadence-detail-meta" aria-label="锚点信息">{detailMeta}</div>
              <div className="cadence-detail-source-row">
                {detailAnchor.reflection ? (
                  <span className="cadence-source-link-wrap">
                    <button
                      type="button"
                      className="cadence-source-link"
                      onClick={() => onViewReflection(detailAnchor.reflection!.id, Boolean(detailAnchor.reflection!.archivedAt))}
                      aria-describedby="cadence-anchor-source-preview"
                    >
                      <ExternalLinkIcon size={12} />
                      <span>来自耳语{detailAnchor.reflection.archivedAt ? '（已归档）' : ''}</span>
                    </button>
                    <span className="cadence-source-preview" id="cadence-anchor-source-preview" role="tooltip">
                      <span className="cadence-source-preview-time">{formatAnchorTime(detailAnchor.reflection.createdAt)}</span>
                      <span>{excerpt(detailAnchor.reflection.body, 180)}</span>
                    </span>
                  </span>
                ) : (
                  <span className="cadence-source-unbound">未关联耳语</span>
                )}
              </div>
              <button
                type="button"
                className="cadence-history-trigger"
                onClick={openHistory}
              >
                <HistoryIcon size={13} />
                <span>历史版本 ({detailAnchor.versionNo})</span>
              </button>
            </footer>
          </section>
        </div>
        {historyOpen && (
          <ReflectionDrawer
            labelledBy="cadence-anchor-history-title"
            width="editor"
            onClose={() => setHistoryOpen(false)}
          >
            <section className="cadence-reflection-subpage cadence-history-sheet" aria-labelledby="cadence-anchor-history-title">
              <header className="cadence-reflection-page-head">
                <div>
                  <h2 id="cadence-anchor-history-title">历史版本</h2>
                </div>
                <button
                  type="button"
                  className="cadence-reflection-drawer-close"
                  aria-label="关闭历史版本"
                  onClick={() => setHistoryOpen(false)}
                >
                  <CloseIcon size={18} />
                </button>
              </header>
              <div className="cadence-history-sheet-body">
                {historyLoading && <p className="cadence-reflection-inline-hint" role="status">正在读取历史版本…</p>}
                {historyError && (
                  <div className="cadence-alert cadence-reflection-error" role="alert">
                    <span>{historyError}</span>
                    <button
                      type="button"
                      className="cadence-button cadence-button-secondary cadence-button-compact"
                      onClick={() => void loadHistory(detailAnchor.id)}
                    >
                      重新读取
                    </button>
                  </div>
                )}
                {!historyLoading && !historyError && history.length > 0 && (
                  <ol className="cadence-anchor-version-list">
                    {history.map((version) => (
                      <li key={version.versionNo}>
                        <article className={'cadence-anchor-version' + (version.current ? ' is-current' : '')}>
                          <div className="cadence-anchor-version-head">
                            <span>第 {version.versionNo} 版</span>
                            {version.current && <span>当前</span>}
                            <time dateTime={version.createdAt}>{formatAnchorTime(version.createdAt)}</time>
                          </div>
                          <p className="cadence-anchor-version-body">{version.body}</p>
                        </article>
                      </li>
                    ))}
                  </ol>
                )}
                {!historyLoading && !historyError && history.length === 0 && (
                  <p className="cadence-reflection-inline-hint">还没有历史版本。</p>
                )}
              </div>
            </section>
          </ReflectionDrawer>
        )}
        {renderDeleteDialog()}
      </>
    );
  }

  if (editor) {
    return (
      <>
        <div className="cadence-anchor-workspace cadence-detail-view">
          <section className="cadence-anchor-reader cadence-detail-page cadence-editor-page" aria-labelledby="cadence-anchor-editor-title">
            <form className="cadence-editor-form" onSubmit={(event) => void saveAnchor(event)}>
              <header className="cadence-detail-bar cadence-editor-bar">
                <h2 id="cadence-anchor-editor-title" className="cadence-visually-hidden">
                  {editor.mode === 'edit' ? '编辑锚点' : '写一个锚点'}
                </h2>
                <button
                  type="button"
                  className="cadence-reader-back"
                  onClick={requestCloseEditor}
                  disabled={saving || deletingId !== null}
                >
                  <ArrowLeftIcon size={15} />
                  <span>{detailAnchor ? '返回详情' : '返回列表'}</span>
                </button>
                <div className="cadence-reader-actions">
                  <button
                    type="submit"
                    className="cadence-reader-save"
                    disabled={saving || deletingId !== null || !body.trim() || characterCount > MAX_ANCHOR_CHARS}
                  >
                    {saving ? '正在保存…' : editor.mode === 'edit' ? '保存修改' : '保存'}
                  </button>
                </div>
              </header>
              <div className="cadence-editor-main">
                <label className="cadence-reflection-field cadence-anchor-body-field cadence-editor-writing-field" htmlFor="cadence-anchor-body">
                  <span className="cadence-visually-hidden">锚点正文</span>
                  <textarea
                    id="cadence-anchor-body"
                    value={body}
                    rows={1}
                    placeholder="写下一段锚点正文……"
                    ref={writingAreaRef}
                    onChange={(event) => setBody(event.target.value)}
                    aria-describedby="cadence-anchor-count"
                    autoFocus
                  />
                </label>
                <p
                  id="cadence-anchor-count"
                  className={'cadence-reflection-count cadence-anchor-count' + (characterCount > MAX_ANCHOR_CHARS ? ' is-over' : '')}
                >
                  {characterCount} / {MAX_ANCHOR_CHARS} 字
                </p>
                {formError && <p className="cadence-alert" role="alert">{formError}</p>}
                {discardConfirm && (
                  <div className="cadence-reflection-discard" role="alertdialog" aria-label="确认放弃锚点修改">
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
                        disabled={saving || deletingId !== null}
                      >
                        放弃修改
                      </button>
                    </div>
                  </div>
                )}
                <div className="cadence-editor-options">
                  <label className="cadence-reflection-field cadence-anchor-bind-field" htmlFor="cadence-anchor-reflection">
                    <span>所属耳语</span>
                    <select
                      id="cadence-anchor-reflection"
                      value={editor.reflectionId ?? ''}
                      onChange={(event) => changeBinding(event.target.value)}
                      disabled={saving || deletingId !== null}
                    >
                      <option value="">不关联耳语</option>
                      {reflections
                        .filter((reflection) => !reflection.archivedAt || reflection.id === editor.reflectionId)
                        .map((reflection) => (
                          <option key={reflection.id} value={reflection.id}>
                            {formatAnchorTime(reflection.createdAt)} · {excerpt(reflection.body, 42)}
                            {reflection.archivedAt ? ' · 已归档' : ''}
                          </option>
                        ))}
                    </select>
                  </label>
                  {editor.boundReflection ? (
                    <div className="cadence-anchor-bound">
                      <span>
                        所属耳语 · {formatAnchorTime(editor.boundReflection.createdAt)}
                        {editor.boundReflection.archivedAt && (
                          <span className="cadence-archived-note">来源耳语已归档</span>
                        )}
                      </span>
                      <p>{excerpt(editor.boundReflection.body, 160)}</p>
                      <button
                        type="button"
                        className="cadence-button cadence-button-quiet cadence-button-compact"
                        onClick={viewSourceFromEditor}
                        disabled={saving || deletingId !== null || !editor.reflectionId}
                      >
                        查看这条耳语
                      </button>
                    </div>
                  ) : (
                    <div className="cadence-anchor-bound is-unbound">
                      <span>未关联耳语</span>
                    </div>
                  )}
                  {rebindNote && <p className="cadence-anchor-rebind-note" role="note">{rebindNote}</p>}
                </div>
              </div>
              {editor.mode === 'edit' && editor.original && (
                <footer className="cadence-editor-foot">
                  <button
                    type="button"
                    className="cadence-button cadence-button-danger-quiet cadence-reflection-delete-trigger"
                    onClick={() => {
                      setFormError('');
                      setDiscardConfirm(false);
                      setDeleteTarget(editor.original);
                    }}
                    disabled={saving || deletingId !== null}
                  >
                    删除这个锚点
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

  return (
    <>
      <div
        className="cadence-anchor-workspace"
      >
        {notice && (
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
              onClick={() => void refreshData()}
              disabled={listLoading}
            >
              重新读取
            </button>
          </div>
        )}

        {filtersOpen && (
          <div id="cadence-anchor-filters" className="cadence-anchor-filters-panel">
            <div className="cadence-reflection-filters" role="group" aria-label="按来源筛选锚点">
              <button
                type="button"
                className={`cadence-reflection-filter-chip${originFilter === 'all' ? ' is-active' : ''}`}
                aria-pressed={originFilter === 'all'}
                onClick={() => setOriginFilter('all')}
                disabled={listLoading}
              >
                全部
              </button>
              <button
                type="button"
                className={`cadence-reflection-filter-chip${originFilter === UNBOUND_FILTER ? ' is-active' : ''}`}
                aria-pressed={originFilter === UNBOUND_FILTER}
                onClick={() => setOriginFilter(UNBOUND_FILTER)}
                disabled={listLoading}
              >
                <span className="cadence-reflection-chip-name">未关联耳语</span>
                <span className="cadence-reflection-chip-count">{unboundCount}</span>
              </button>
              {sourceFilters.map((reflection) => (
                <button
                  key={reflection.id}
                  type="button"
                  className={`cadence-reflection-filter-chip${originFilter === reflection.id ? ' is-active' : ''}`}
                  aria-pressed={originFilter === reflection.id}
                  onClick={() => setOriginFilter(reflection.id)}
                  disabled={listLoading}
                  title={`来源耳语：${reflection.body}`}
                >
                  <span className="cadence-reflection-chip-name">{excerpt(reflection.body, 16)}</span>
                  <span className="cadence-reflection-chip-count">
                    {scopedAnchors.filter((anchor) => anchor.reflectionId === reflection.id).length}
                  </span>
                </button>
              ))}
              {hasUnknownSourceFilter && (
                <button
                  type="button"
                  className="cadence-reflection-filter-chip is-active"
                  aria-pressed="true"
                  onClick={() => setOriginFilter('all')}
                >
                  <span className="cadence-reflection-chip-name">原来源耳语</span>
                  <span className="cadence-reflection-chip-count">0</span>
                </button>
              )}
            </div>
        <div className="cadence-list-filters cadence-anchor-list-filters">
          <div className="cadence-segmented cadence-list-view" role="group" aria-label="查看当前或已归档的锚点">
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
          <div className="cadence-list-filter-group" role="group" aria-label="按锚点写入时间筛选">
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
          <div className="cadence-list-filter-group" role="group" aria-label="按锚点当前状态筛选">
            <span className="cadence-list-filter-label">状态</span>
            <div className="cadence-segmented cadence-list-status">
              <button
                type="button"
                className={statusFilter === 'all' ? 'is-active' : ''}
                aria-pressed={statusFilter === 'all'}
                onClick={() => setStatusFilter('all')}
              >
                全部
              </button>
              {ANCHOR_STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={statusFilter === status ? 'is-active' : ''}
                  aria-pressed={statusFilter === status}
                  onClick={() => setStatusFilter(status)}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
          {hasAnchorFilters && (
            <button
              type="button"
              className="cadence-button cadence-button-quiet cadence-button-compact cadence-clear-filters"
              onClick={clearAnchorFilters}
              disabled={listLoading}
            >
              清除筛选
            </button>
          )}
        </div>
          </div>
        )}
        {hasAnchorFilters && (
          <div className="cadence-active-filters" aria-label="当前筛选">
            {originFilter !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setOriginFilter('all');
                  onClearSourceFilter?.();
                }}
              >
                {originFilter === UNBOUND_FILTER
                  ? '未关联耳语'
                  : activeSourceReflection
                    ? `来源 · ${excerpt(activeSourceReflection.body, 12)}`
                    : '原来源耳语'} <span aria-hidden="true">×</span>
              </button>
            )}
            {archiveView === 'archived' && (
              <button type="button" onClick={() => void switchArchiveView('active')} disabled={listLoading}>
                已归档 <span aria-hidden="true">×</span>
              </button>
            )}
            {range !== 'all' && (
              <button type="button" onClick={() => setRange('all')}>
                {anchorRangeLabel} <span aria-hidden="true">×</span>
              </button>
            )}
            {statusFilter !== 'all' && (
              <button type="button" onClick={() => setStatusFilter('all')}>
                {statusFilter} <span aria-hidden="true">×</span>
              </button>
            )}
            <button
              type="button"
              className="cadence-active-filters-clear"
              onClick={clearAnchorFilters}
              disabled={listLoading}
            >
              清除
            </button>
          </div>
        )}

        <section className="cadence-reflection-timeline" aria-label="锚点列表" aria-busy={listLoading}>
          {visibleAnchors.length > 0 ? (
            <ol className="cadence-reflection-entries">
              {visibleAnchors.map((anchor) => (
                <li key={anchor.id}>
                  <article
                    className={`cadence-reflection-entry cadence-anchor-card${archiveView === 'archived' ? ' is-archived' : ''}`}
                    aria-labelledby={`cadence-anchor-${anchor.id}`}
                  >
                    <div className="cadence-list-topline">
                      <time className="cadence-list-time" dateTime={anchor.createdAt}>{formatAnchorTime(anchor.createdAt)}</time>
                      <label className={`cadence-anchor-status-select cadence-anchor-list-status ${anchorStatusClass(anchor.status)}`}>
                        <span className="cadence-visually-hidden">状态</span>
                        <select
                          value={anchor.status}
                          onChange={(event) => void changeAnchorStatus(anchor, event.target.value as AnchorStatus)}
                          disabled={listLoading || deletingId !== null || statusBusyId !== null}
                          aria-label={`更改这个锚点的状态：${excerpt(anchor.body, 24)}`}
                          aria-busy={statusBusyId === anchor.id}
                        >
                          {ANCHOR_STATUSES.map((status) => (
                            <option key={status} value={status}>{status}</option>
                          ))}
                        </select>
                      </label>
                      {anchor.reflectionId === null || !anchor.reflection ? (
                        <span className="cadence-anchor-unbound">未关联耳语</span>
                      ) : anchor.reflection.archivedAt ? (
                        <span className="cadence-archived-note">来源已归档</span>
                      ) : null}
                      <details className="cadence-card-menu">
                        <summary aria-label={`更多操作：${excerpt(anchor.body, 28)}`}>
                          <MoreHorizontalIcon size={18} />
                        </summary>
                        <div className="cadence-overflow-menu" role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={(event) => {
                              event.currentTarget.closest('details')?.removeAttribute('open');
                              openDetail(anchor);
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
                              openEdit(anchor);
                            }}
                            disabled={listLoading || deletingId !== null}
                          >
                            编辑
                          </button>
                          {archiveView === 'archived' ? (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open');
                                void restoreAnchorById(anchor.id);
                              }}
                              disabled={listLoading || archiveBusyId !== null}
                            >
                              {archiveBusyId === anchor.id ? '正在恢复…' : '恢复到当前列表'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open');
                                void changeAnchorArchive(anchor, true);
                              }}
                              disabled={listLoading || archiveBusyId !== null}
                            >
                              {archiveBusyId === anchor.id ? '正在归档…' : '归档'}
                            </button>
                          )}
                          {anchor.reflectionId !== null && anchor.reflection && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={(event) => {
                                event.currentTarget.closest('details')?.removeAttribute('open');
                                onViewReflection(anchor.reflectionId!, Boolean(anchor.reflection!.archivedAt));
                              }}
                              disabled={listLoading || deletingId !== null}
                            >
                              查看来源耳语
                            </button>
                           )}
                        </div>
                      </details>
                    </div>
                    <h3 id={`cadence-anchor-${anchor.id}`} className="cadence-list-item-label">
                      <button
                        type="button"
                        className="cadence-list-open"
                        aria-label={`查看详情：${listLabel(anchor.body)}`}
                        onClick={() => openDetail(anchor)}
                        disabled={listLoading}
                      >
                        {listLabel(anchor.body)}
                      </button>
                    </h3>
                  </article>
                </li>
              ))}
            </ol>
          ) : !listLoading && !listError ? (
            <div className="cadence-reflection-empty">
              <p>
                {archiveView === 'archived'
                  ? '还没有已归档的锚点。'
                  : filtersActive
                    ? '当前筛选下没有锚点。'
                    : '还没有锚点。'}
              </p>
            </div>
          ) : null}
        </section>
      </div>

      {renderDeleteDialog()}
    </>
  );
}
