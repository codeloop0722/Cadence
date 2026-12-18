import * as React from 'react';
import { apiRequest } from '../../../packages/web-client/src/api';
import { ReflectionDrawer } from './ReflectionDrawer';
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
  versionNo: number | null;
}

interface AnchorWorkspaceProps {
  apiBase: string;
  token: string | null;
  sourceReflectionId?: string | null;
  onClearSourceFilter?: () => void;
  onViewReflection: (reflectionId: string, archived?: boolean) => void;
  focusAnchor?: { id: string; nonce: number } | null;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '这次操作没有完成，请重试。';
}

function formatAnchorTime(value: string): string {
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
  onViewReflection,
  focusAnchor = null,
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
  const [locatedAnchorId, setLocatedAnchorId] = React.useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = React.useState(false);

  const [editor, setEditor] = React.useState<AnchorEditorSession | null>(null);
  const [body, setBody] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState('');
  const [discardConfirm, setDiscardConfirm] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [history, setHistory] = React.useState<AnchorVersion[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [historyError, setHistoryError] = React.useState('');

  const writeButtonRef = React.useRef<HTMLButtonElement>(null);
  const returnFocusRef = React.useRef<HTMLElement | null>(null);
  const overlayWasOpenRef = React.useRef(false);
  const historyRequestRef = React.useRef(0);
  const noticeTimerRef = React.useRef<number | null>(null);
  const handledFocusNonceRef = React.useRef(0);
  const cardRefs = React.useRef(new Map<string, HTMLElement>());
  const tokenRef = token;
  const overlayOpen = editor !== null;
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

  React.useEffect(() => {
    if (overlayWasOpenRef.current && !overlayOpen) {
      const target = returnFocusRef.current;
      returnFocusRef.current = null;
      if (target && target.isConnected) target.focus();
      else writeButtonRef.current?.focus();
    }
    overlayWasOpenRef.current = overlayOpen;
  }, [overlayOpen]);

  React.useEffect(() => () => {
    historyRequestRef.current += 1;
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
  }, []);

  React.useEffect(() => {
    if (!locatedAnchorId) return undefined;
    const timer = window.setTimeout(() => setLocatedAnchorId(null), 3800);
    return () => window.clearTimeout(timer);
  }, [locatedAnchorId]);

  // A search result names the exact anchor. If a local source filter hides it,
  // widen to all anchors first, then locate the card and open its drawer.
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
    setLocatedAnchorId(target.id);
    const card = cardRefs.current.get(target.id);
    if (card) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      card.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    openEdit(target);
  }, [anchors, archiveView, focusAnchor, initialLoading, listLoading, originFilter, range, statusFilter]);

  async function refreshData(nextArchiveView: 'active' | 'archived' = archiveView) {
    setListLoading(true);
    try {
      const [nextAnchors, nextReflections] = await Promise.all([
        readAnchors(nextArchiveView),
        readReflectionsForBinding(),
      ]);
      setAnchors(nextAnchors);
      setReflections(nextReflections);
      setListError('');
    } catch (caught) {
      setListError(messageOf(caught));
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
      await apiRequest<{ anchor: AnchorEntry }>(
        apiBase,
        `${REFLECTION_API}/anchors/${encodeURIComponent(id)}`,
        { method: 'PATCH', token: tokenRef, body: { archived: false } },
      );
      setNotice('锚点已恢复到当前列表；状态、版本和来源都没有变化。');
      await refreshData(archiveView);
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

  function rememberFocusTarget() {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  function closeEditor() {
    historyRequestRef.current += 1;
    setEditor(null);
    setBody('');
    setFormError('');
    setDiscardConfirm(false);
    setDeleteConfirmOpen(false);
    setHistory([]);
    setHistoryError('');
    setHistoryLoading(false);
  }

  function openCreate() {
    rememberFocusTarget();
    setNotice('');
    const defaultReflectionId = originFilter !== 'all' && originFilter !== UNBOUND_FILTER
      ? originFilter
      : null;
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
      versionNo: null,
    });
    setBody('');
    setFormError('');
    setDiscardConfirm(false);
    setDeleteConfirmOpen(false);
    setHistory([]);
    setHistoryError('');
    setHistoryLoading(false);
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
      if (requestId === historyRequestRef.current) setHistory(result.versions);
    } catch (caught) {
      if (requestId === historyRequestRef.current) setHistoryError(messageOf(caught));
    } finally {
      if (requestId === historyRequestRef.current) setHistoryLoading(false);
    }
  }

  function openEdit(anchor: AnchorEntry) {
    rememberFocusTarget();
    setNotice('');
    setEditor({
      mode: 'edit',
      id: anchor.id,
      initialReflectionId: anchor.reflectionId,
      reflectionId: anchor.reflectionId,
      initialBody: anchor.body,
      boundReflection: anchor.reflection,
      versionNo: anchor.versionNo,
    });
    setBody(anchor.body);
    setFormError('');
    setDiscardConfirm(false);
    setDeleteConfirmOpen(false);
    setHistory([]);
    setHistoryError('');
    void loadHistory(anchor.id);
  }

  function requestCloseEditor() {
    if (saving || deletingId !== null) return;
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
    if (deleteConfirmOpen) return;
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
          setNotice(
            `已保存为第 ${result.anchor.versionNo} 版${bindingChanged ? '，归属也已更新' : ''}；旧版本仍留在版本历史里。`,
          );
        } else if (result.anchor.reflectionId === null) {
          setNotice('锚点已移出为未关联；正文版本、状态和状态时间都没有改动，之后仍可重新绑定。');
        } else {
          setNotice('锚点已改为绑定到所选反思；正文版本、状态和状态时间都没有改动。');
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
            ? '锚点已创建，暂未关联反思；之后可以在这里重新绑定。'
            : '锚点已创建并绑定到所选反思。',
        );
      }
      closeEditor();
      await refreshData();
    } catch (caught) {
      setFormError(messageOf(caught));
    } finally {
      setSaving(false);
    }
  }

  async function deleteAnchor() {
    if (!editor?.id || deletingId) return;
    setDeletingId(editor.id);
    setListError('');
    setNotice('');
    try {
      await apiRequest<{ deleted: true; id: string }>(
        apiBase,
        `${REFLECTION_API}/anchors/${encodeURIComponent(editor.id)}`,
        { method: 'DELETE', token: tokenRef },
      );
      closeEditor();
      setNotice('锚点及其全部版本历史已删除；反思原文和其他锚点都还在。');
      await refreshData();
    } catch (caught) {
      setDeleteConfirmOpen(false);
      setFormError(messageOf(caught));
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
      setNotice(`锚点状态已改为“${result.anchor.status}”；正文、版本和归属都没有改动，只有状态及其时间更新。`);
    } catch (caught) {
      setListError(messageOf(caught));
    } finally {
      setStatusBusyId(null);
    }
  }

  function viewSourceFromEditor() {
    if (!editor || !editor.reflectionId || saving) return;
    if (dirty) {
      setFormError('有尚未保存的修改。请先保存，或取消并关闭，再查看这条反思。');
      return;
    }
    const reflectionId = editor.reflectionId;
    const archived = Boolean(editor.boundReflection?.archivedAt);
    closeEditor();
    onViewReflection(reflectionId, archived);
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
  const filterCount = (originFilter !== 'all' ? 1 : 0)
    + (range !== 'all' ? 1 : 0)
    + (statusFilter !== 'all' ? 1 : 0)
    + (archiveView === 'archived' ? 1 : 0);
  const bindingChanged = editor !== null && editor.reflectionId !== editor.initialReflectionId;

  let rebindNote = '';
  if (editor && editor.mode === 'edit' && bindingChanged) {
    const oldReflection = reflections.find((item) => item.id === editor.initialReflectionId) ?? null;
    const fromLabel = editor.initialReflectionId
      ? `「${excerpt(oldReflection?.body ?? '原反思', 24)}」`
      : '未关联反思';
    const toLabel = editor.reflectionId
      ? `「${excerpt(editor.boundReflection?.body ?? '所选反思', 24)}」`
      : '未关联反思';
    rebindNote = editor.reflectionId === null
      ? `保存后：从${fromLabel}移出，变为未关联。锚点不会被删除；正文版本、状态、状态时间和全部版本历史都保留。`
      : `保存后：从${fromLabel}改为绑定${toLabel}。原反思正文不变，锚点不会被删除；正文版本、状态、状态时间和全部版本历史都保留。`;
  }

  return (
    <>
      <div
        className="cadence-anchor-workspace"
        aria-hidden={overlayOpen || undefined}
        inert={overlayOpen ? true : undefined}
      >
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
              onClick={() => void refreshData()}
              disabled={listLoading}
            >
              重新读取
            </button>
          </div>
        )}

        <div className="cadence-reflection-toolbar cadence-anchor-toolbar" role="group" aria-label="锚点工具栏">
          <div className="cadence-reflection-toolbar-left">
            <button
              type="button"
              className="cadence-reflection-tool-toggle"
              aria-expanded={filtersOpen}
              aria-controls="cadence-anchor-filters"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              筛选{filterCount > 0 ? ` · ${filterCount}` : ''}
            </button>
          </div>
          <button
            ref={writeButtonRef}
            type="button"
            className="cadence-button cadence-button-primary cadence-reflection-write"
            onClick={openCreate}
            disabled={listLoading}
          >
            写一个锚点
          </button>
        </div>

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
                <span className="cadence-reflection-chip-name">未关联反思</span>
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
                  title={`来源反思：${reflection.body}`}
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
                  <span className="cadence-reflection-chip-name">原来源反思</span>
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
          {filtersActive && (
            <button
              type="button"
              className="cadence-button cadence-button-quiet cadence-button-compact cadence-clear-filters"
              onClick={() => {
                if (originFilter !== 'all') setOriginFilter('all');
                setRange('all');
                setStatusFilter('all');
              }}
            >
              清除筛选
            </button>
          )}
        </div>
          </div>
        )}
        {archiveView === 'archived' && (
          <p className="cadence-archive-view-note" role="note">已归档的锚点仍保留原文与历史，可随时恢复。</p>
        )}

        <section className="cadence-reflection-timeline" aria-label="锚点列表" aria-busy={listLoading}>
          {visibleAnchors.length > 0 ? (
            <ol className="cadence-reflection-entries">
              {visibleAnchors.map((anchor) => (
                <li
                  key={anchor.id}
                  ref={(node) => {
                    if (node) cardRefs.current.set(anchor.id, node);
                    else cardRefs.current.delete(anchor.id);
                  }}
                >
                  <article
                    className={`cadence-reflection-entry cadence-anchor-card${locatedAnchorId === anchor.id ? ' is-located' : ''}${archiveView === 'archived' ? ' is-archived' : ''}`}
                    aria-labelledby={`cadence-anchor-${anchor.id}`}
                  >
                    <h3 id={`cadence-anchor-${anchor.id}`} className="cadence-visually-hidden">锚点正文</h3>
                    <p className="cadence-reflection-body">{anchor.body}</p>
                    <div className="cadence-anchor-meta-row">
                      <label className={`cadence-anchor-status-select ${anchorStatusClass(anchor.status)}`}>
                        <span className="cadence-visually-hidden">状态</span>
                        <select
                          value={anchor.status}
                          onChange={(event) => void changeAnchorStatus(anchor, event.target.value as AnchorStatus)}
                          disabled={listLoading || deletingId !== null || statusBusyId !== null}
                          aria-label={`更改锚点状态：${excerpt(anchor.body, 28)}`}
                          aria-busy={statusBusyId === anchor.id}
                        >
                          {ANCHOR_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                        </select>
                      </label>
                      <span className="cadence-anchor-version">第 {anchor.versionNo} 版</span>
                      {anchor.reflectionId !== null && anchor.reflection ? (
                        <button
                          type="button"
                          className="cadence-anchor-source-inline"
                          onClick={() => onViewReflection(anchor.reflectionId!, Boolean(anchor.reflection!.archivedAt))}
                          disabled={listLoading || deletingId !== null}
                          aria-label={`查看来源反思并定位锚点：${excerpt(anchor.reflection.body, 36)}`}
                          title="查看来源反思并定位锚点"
                        >
                          <span className="cadence-anchor-source-text">{excerpt(anchor.reflection.body, 56)}</span>
                          {anchor.reflection.archivedAt && <span className="cadence-archived-note">来源反思已归档</span>}
                        </button>
                      ) : (
                        <span className="cadence-anchor-unbound">未关联反思</span>
                      )}
                    </div>
                    <footer className="cadence-reflection-entry-foot">
                      <p className="cadence-reflection-time">
                        <time dateTime={anchor.createdAt}>{formatAnchorTime(anchor.createdAt)}</time>
                        {anchor.statusChangedAt && <span> · 状态更新于 {formatAnchorTime(anchor.statusChangedAt)}</span>}
                        {anchor.archivedAt && <span> · 归档于 {formatAnchorTime(anchor.archivedAt)}</span>}
                      </p>
                      <div className="cadence-anchor-card-actions cadence-reflection-card-actions">
                        {archiveView === 'archived' ? (
                          <button
                            type="button"
                            className="cadence-button cadence-button-secondary cadence-button-compact"
                            onClick={() => void restoreAnchorById(anchor.id)}
                            disabled={listLoading || archiveBusyId !== null}
                          >
                            {archiveBusyId === anchor.id ? '正在恢复…' : '恢复到当前列表'}
                          </button>
                        ) : (
                          <details className="cadence-card-menu">
                            <summary aria-label={`更多操作：${excerpt(anchor.body, 28)}`}>···</summary>
                            <div className="cadence-overflow-menu" role="menu">
                              <button
                                type="button"
                                role="menuitem"
                                onClick={(event) => {
                                  event.currentTarget.closest('details')?.removeAttribute('open');
                                  openEdit(anchor);
                                }}
                                disabled={listLoading || deletingId !== null}
                              >
                                编辑锚点
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={(event) => {
                                  event.currentTarget.closest('details')?.removeAttribute('open');
                                  void changeAnchorArchive(anchor, true);
                                }}
                                disabled={listLoading || archiveBusyId !== null}
                              >
                                {archiveBusyId === anchor.id ? '正在归档…' : '归档锚点'}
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
                {archiveView === 'archived'
                  ? '还没有已归档的锚点。暂时放下的锚点会出现在这里，随时可以恢复。'
                  : filtersActive
                    ? '当前筛选下没有锚点。打开筛选清除条件，或写一个。'
                    : '还没有锚点。可以写一个：绑定到哪条反思由你决定，也可以先不绑定。'}
              </p>
            </div>
          ) : null}
        </section>
      </div>

      {editor && (
        <ReflectionDrawer
          labelledBy="cadence-anchor-editor-title"
          width="editor"
          closeDisabled={saving || deletingId !== null}
          onClose={requestCloseEditor}
        >
          <form className="cadence-reflection-drawer-form" onSubmit={(event) => void saveAnchor(event)}>
            <header className="cadence-reflection-drawer-head">
              <div>
                <p className="cadence-eyebrow">{editor.mode === 'edit' ? '编辑锚点' : '新锚点'}</p>
                <h2 id="cadence-anchor-editor-title">{editor.mode === 'edit' ? '编辑锚点' : '写一个锚点'}</h2>
              </div>
              <button
                type="button"
                className="cadence-reflection-drawer-close"
                aria-label="关闭锚点抽屉"
                onClick={requestCloseEditor}
                disabled={saving || deletingId !== null}
              >
                ×
              </button>
            </header>
            <div className="cadence-reflection-drawer-body">
              <p className="cadence-reflection-lede">
                锚点由你自己写。所属反思和正文都可以调整；每次改写正文会追加一版，旧版本只读保留。
              </p>

              <label className="cadence-reflection-field cadence-anchor-bind-field" htmlFor="cadence-anchor-reflection">
                <span>所属反思</span>
                <select
                  id="cadence-anchor-reflection"
                  value={editor.reflectionId ?? ''}
                  onChange={(event) => changeBinding(event.target.value)}
                  disabled={saving || deletingId !== null}
                  autoFocus={editor.mode === 'create'}
                >
                  <option value="">不绑定反思（暂存）</option>
                  {reflections
                    .filter((reflection) => !reflection.archivedAt || reflection.id === editor.reflectionId)
                    .map((reflection) => (
                    <option key={reflection.id} value={reflection.id}>
                      {formatAnchorTime(reflection.createdAt)} · {excerpt(reflection.body, 42)}{reflection.archivedAt ? ' · 已归档' : ''}
                    </option>
                  ))}
                </select>
              </label>

              {editor.boundReflection ? (
                <div className="cadence-anchor-bound">
                  <span>
                    当前所属反思 · {formatAnchorTime(editor.boundReflection.createdAt)}
                    {editor.boundReflection.archivedAt && <span className="cadence-archived-note">来源反思已归档</span>}
                  </span>
                  <p>{excerpt(editor.boundReflection.body, 150)}</p>
                  <button
                    type="button"
                    className="cadence-button cadence-button-quiet cadence-button-compact"
                    onClick={viewSourceFromEditor}
                    disabled={saving || deletingId !== null || !editor.reflectionId}
                  >
                    查看这条反思
                  </button>
                </div>
              ) : (
                <div className="cadence-anchor-bound is-unbound">
                  <span>未关联反思</span>
                  <p>未绑定时仍保留在这里，版本、状态和状态时间都不会丢，也可以被搜索和重新绑定。</p>
                </div>
              )}

              {rebindNote && <p className="cadence-anchor-rebind-note" role="note">{rebindNote}</p>}
              {editor.mode === 'edit' && bindingChanged && (
                <p className="cadence-reflection-inline-hint">
                  归属变化不会新增正文版本；只有改写正文，保存后才会新增版本。
                </p>
              )}

              <label className="cadence-reflection-field cadence-anchor-body-field" htmlFor="cadence-anchor-body">
                <span>{editor.mode === 'edit' ? '锚点正文（改写后会新增一个版本）' : '锚点正文'}</span>
                <textarea
                  id="cadence-anchor-body"
                  value={body}
                  rows={8}
                  placeholder="例如：先做好眼前这一小步，不急着想完整。"
                  onChange={(event) => setBody(event.target.value)}
                  aria-describedby="cadence-anchor-count cadence-anchor-body-hint"
                  autoFocus={editor.mode === 'edit'}
                />
              </label>
              <p id="cadence-anchor-body-hint" className="cadence-reflection-inline-hint cadence-anchor-body-hint">
                只保存你亲手写下的原文，不评分、不生成、不替你改写。
              </p>
              <p
                id="cadence-anchor-count"
                className={`cadence-reflection-count cadence-anchor-count${characterCount > MAX_ANCHOR_CHARS ? ' is-over' : ''}`}
              >
                {characterCount} / {MAX_ANCHOR_CHARS} 字
              </p>

              {editor.mode === 'edit' && (
                <section className="cadence-anchor-versions" aria-label="锚点版本历史">
                  <div className="cadence-anchor-versions-head">
                    <h3>版本历史</h3>
                    {!historyLoading && !historyError && <span>共 {history.length} 版 · 新的在上</span>}
                  </div>
                  <p className="cadence-reflection-inline-hint">每次改写正文都会新增一版。下面的旧版本和当时的时间都只读，不能覆盖；改归属不会增加版本。</p>
                  {historyLoading && <p className="cadence-reflection-inline-hint" role="status">正在读取版本历史…</p>}
                  {historyError && (
                    <div className="cadence-alert cadence-reflection-error" role="alert">
                      <span>{historyError}</span>
                      <button
                        type="button"
                        className="cadence-button cadence-button-secondary cadence-button-compact"
                        onClick={() => { if (editor.id) void loadHistory(editor.id); }}
                      >
                        重新读取版本
                      </button>
                    </div>
                  )}
                  {!historyLoading && !historyError && history.length > 0 && (
                    <ol className="cadence-anchor-version-list">
                      {history.map((version) => (
                        <li key={version.versionNo}>
                          <article className={`cadence-anchor-version${version.current ? ' is-current' : ''}`}>
                            <div className="cadence-anchor-version-head">
                              <strong>第 {version.versionNo} 版</strong>
                              <span className="cadence-anchor-version-badge">{version.current ? '当前版本' : '历史 · 只读'}</span>
                              <time dateTime={version.createdAt}>{formatAnchorTime(version.createdAt)}</time>
                            </div>
                            <p className="cadence-anchor-version-body">{version.body}</p>
                          </article>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              )}

              {formError && <p className="cadence-alert" role="alert">{formError}</p>}
              {discardConfirm && (
                <div className="cadence-reflection-discard" role="alertdialog" aria-label="确认放弃锚点修改">
                  <p>有尚未保存的修改。放弃后会丢失这次输入，已有的锚点版本和归属不会被改动。</p>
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
                <div className="cadence-reflection-delete-confirm cadence-reflection-editor-delete" role="alertdialog" aria-label="确认删除锚点">
                  <p>
                    确定删除这个锚点？它的全部 {editor.versionNo ?? history.length} 个版本（含历史）都会永久删除，无法找回。
                    {editor.boundReflection ? ' 所属反思的原文不会被删除。' : ' 它目前未关联任何反思。'}
                  </p>
                  <div>
                    <button
                      type="button"
                      className="cadence-button cadence-button-danger cadence-button-compact"
                      onClick={() => void deleteAnchor()}
                      disabled={deletingId !== null || saving}
                    >
                      {deletingId !== null ? '正在删除…' : '确认删除锚点'}
                    </button>
                    <button
                      type="button"
                      className="cadence-button cadence-button-quiet"
                      onClick={() => setDeleteConfirmOpen(false)}
                      disabled={deletingId !== null || saving}
                      autoFocus
                    >
                      取消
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
                    disabled={saving || deletingId !== null || deleteConfirmOpen}
                  >
                    删除这个锚点
                  </button>
                )}
                <div className="cadence-reflection-editor-foot-actions">
                  <button
                    type="button"
                    className="cadence-button cadence-button-secondary"
                    onClick={requestCloseEditor}
                    disabled={saving || deletingId !== null}
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="cadence-button cadence-button-primary"
                    disabled={saving || deletingId !== null || deleteConfirmOpen || !body.trim() || characterCount > MAX_ANCHOR_CHARS}
                  >
                    {saving
                      ? '正在保存…'
                      : editor.mode === 'edit'
                        ? '保存修改'
                        : '创建锚点'}
                  </button>
                </div>
              </div>
            </footer>
          </form>
        </ReflectionDrawer>
      )}
    </>
  );
}
