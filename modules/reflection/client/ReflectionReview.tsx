import * as React from 'react';
import { formatCadenceDate } from '../../../packages/web-client/src/format-date';
import { apiRequest } from '../../../packages/web-client/src/api';
import {
  ANCHOR_STATUSES,
  AnchorStatus,
  REVIEW_RANGES,
  ReviewRange,
  anchorStatusClass,
  withinReviewRange,
} from './reflection-status';
import { ArrowLeftIcon, SlidersHorizontalIcon } from './ui-icons';

const REFLECTION_API = '/api/v1/m/reflection';

interface ReviewReflection {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

interface ReviewAnchor {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  status: AnchorStatus;
  statusChangedAt: string | null;
  archivedAt: string | null;
  reflectionId: string | null;
  reflection: ReviewReflection | null;
}

interface ReflectionReviewProps {
  apiBase: string;
  token: string | null;
  onClose: () => void;
}

type ReviewObject = 'reflections' | 'anchors';
type ReviewStatus = 'all' | AnchorStatus;

function messageOf(caught: unknown): string {
  return caught instanceof Error ? caught.message : '这次没有读到记录，请重试。';
}

function formatReviewTime(value: string): string {
  return formatCadenceDate(value);
}

function byOldestFirst(left: { createdAt: string; id: string }, right: { createdAt: string; id: string }): number {
  return left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id);
}

/**
 * Read-only manual review. It shows the user's own words, current status and
 * time; deciding what they mean or what to do next stays with the user.
 */
export function ReflectionReview({ apiBase, token, onClose }: ReflectionReviewProps) {
  const [object, setObject] = React.useState<ReviewObject>('reflections');
  const [range, setRange] = React.useState<ReviewRange>('all');
  const [status, setStatus] = React.useState<ReviewStatus>('all');
  const [reflections, setReflections] = React.useState<ReviewReflection[]>([]);
  const [anchors, setAnchors] = React.useState<ReviewAnchor[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [reloadNonce, setReloadNonce] = React.useState(0);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const tokenRef = token;

  React.useEffect(() => {
    let active = true;
    if (!tokenRef) {
      setError('登录状态已失效，请重新登录。');
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    setError('');
    void Promise.all([
      apiRequest<{ reflections: ReviewReflection[] }>(
        apiBase,
        `${REFLECTION_API}/reflections?archived=false`,
        { token: tokenRef },
      ),
      apiRequest<{ anchors: ReviewAnchor[] }>(
        apiBase,
        `${REFLECTION_API}/anchors?archived=false`,
        { token: tokenRef },
      ),
    ])
      .then(([reflectionResult, anchorResult]) => {
        if (!active) return;
        setReflections(reflectionResult.reflections);
        setAnchors(anchorResult.anchors);
        setLoaded(true);
      })
      .catch((caught: unknown) => {
        if (active) setError(messageOf(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [apiBase, reloadNonce, tokenRef]);

  const visibleReflections = React.useMemo(
    () => reflections
      .filter((entry) => !entry.archivedAt && withinReviewRange(entry.createdAt, range))
      .sort(byOldestFirst),
    [range, reflections],
  );
  const visibleAnchors = React.useMemo(
    () => anchors
      .filter((anchor) => !anchor.archivedAt
        && withinReviewRange(anchor.createdAt, range)
        && (status === 'all' || anchor.status === status))
      .sort(byOldestFirst),
    [anchors, range, status],
  );
  const visibleCount = object === 'reflections' ? visibleReflections.length : visibleAnchors.length;
  const rangeLabel = REVIEW_RANGES.find((option) => option.value === range)?.label ?? '';
  const statusActive = object === 'anchors' && status !== 'all';
  const filtersActive = object !== 'reflections' || range !== 'all' || statusActive;

  function clearReviewFilters() {
    setObject('reflections');
    setRange('all');
    setStatus('all');
  }

  return (
    <section className="cadence-review cadence-review-page" aria-labelledby="cadence-review-title">
      <header className="cadence-detail-bar">
        <h2 id="cadence-review-title" className="cadence-visually-hidden">回顾</h2>
        <button
          type="button"
          className="cadence-reader-back"
          onClick={onClose}
        >
          <ArrowLeftIcon size={15} />
          <span>返回列表</span>
        </button>
      </header>
      <div className="cadence-review-body">
        <div className="cadence-review-toolbar">
          <button
            type="button"
            className="cadence-reflection-tool-toggle"
            aria-expanded={filtersOpen}
            aria-controls="cadence-review-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontalIcon size={14} />
            <span>筛选</span>
          </button>
        </div>
        {filtersOpen && (
        <div id="cadence-review-filters" className="cadence-review-controls">
          <div className="cadence-review-control" role="group" aria-label="回顾对象">
            <span>看什么</span>
            <div className="cadence-review-segments">
              <button
                type="button"
                className={object === 'reflections' ? 'is-active' : ''}
                aria-pressed={object === 'reflections'}
                onClick={() => setObject('reflections')}
              >
                耳语
              </button>
              <button
                type="button"
                className={object === 'anchors' ? 'is-active' : ''}
                aria-pressed={object === 'anchors'}
                onClick={() => setObject('anchors')}
              >
                锚点
              </button>
            </div>
          </div>
          <div className="cadence-review-control" role="group" aria-label="写下时间范围">
            <span>写下时间</span>
            <div className="cadence-review-segments">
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
          {object === 'anchors' && (
            <div className="cadence-review-control" role="group" aria-label="当前状态">
              <span>当前状态</span>
              <div className="cadence-review-segments cadence-review-statuses">
                <button
                  type="button"
                  className={status === 'all' ? 'is-active' : ''}
                  aria-pressed={status === 'all'}
                  onClick={() => setStatus('all')}
                >
                  全部
                </button>
                {ANCHOR_STATUSES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={status === value ? 'is-active' : ''}
                    aria-pressed={status === value}
                    onClick={() => setStatus(value)}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        )}
        {filtersActive && (
          <div className="cadence-active-filters" aria-label="当前筛选">
            {object !== 'reflections' && (
              <button type="button" onClick={() => setObject('reflections')}>
                锚点 <span aria-hidden="true">×</span>
              </button>
            )}
            {range !== 'all' && (
              <button type="button" onClick={() => setRange('all')}>
                {rangeLabel} <span aria-hidden="true">×</span>
              </button>
            )}
            {statusActive && (
              <button type="button" onClick={() => setStatus('all')}>
                {status} <span aria-hidden="true">×</span>
              </button>
            )}
            <button type="button" className="cadence-active-filters-clear" onClick={clearReviewFilters}>
              清除
            </button>
          </div>
        )}

        {error && (
          <div className="cadence-alert cadence-reflection-error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="cadence-button cadence-button-secondary cadence-button-compact"
              onClick={() => setReloadNonce((nonce) => nonce + 1)}
              disabled={loading}
            >
              重新读取
            </button>
          </div>
        )}
        {!loaded && loading && <p className="cadence-review-loading" role="status">正在读取记录…</p>}

        {loaded && (
          <section className="cadence-review-results" aria-label="回顾记录" aria-busy={loading}>
            {visibleCount === 0 ? (
              <p className="cadence-review-empty">
                {range === 'all' ? '还没有可以回顾的记录。' : '这个时间范围内没有记录。'}
              </p>
            ) : object === 'reflections' ? (
              <ol className="cadence-review-list">
                {visibleReflections.map((entry) => (
                  <li key={entry.id}>
                    <article className="cadence-review-item">
                      <header className="cadence-review-item-head">
                        <time dateTime={entry.createdAt}>{formatReviewTime(entry.createdAt)}</time>
                      </header>
                      <p className="cadence-review-text">{entry.body}</p>
                    </article>
                  </li>
                ))}
              </ol>
            ) : (
              <ol className="cadence-review-list">
                {visibleAnchors.map((anchor) => (
                  <li key={anchor.id}>
                    <article className="cadence-review-item">
                      <header className="cadence-review-item-head">
                        <time dateTime={anchor.createdAt}>{formatReviewTime(anchor.createdAt)}</time>
                        <span className={`cadence-status-badge ${anchorStatusClass(anchor.status)}`}>{anchor.status}</span>
                        {anchor.reflection?.archivedAt && <span className="cadence-archived-note">来源已归档</span>}
                      </header>
                      <p className="cadence-review-text">{anchor.body}</p>
                    </article>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
      </div>
    </section>
  );
}
