import * as React from 'react';
import { apiRequest } from '../../../packages/web-client/src/api';
import {
  ANCHOR_STATUSES,
  AnchorStatus,
  REVIEW_RANGES,
  ReviewRange,
  anchorStatusClass,
  withinReviewRange,
} from './reflection-status';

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

  return (
    <div className="cadence-reflection-drawer-shell cadence-review">
      <header className="cadence-reflection-drawer-head">
        <div>
          <p className="cadence-eyebrow">手动回顾</p>
          <h2 id="cadence-review-title">回顾</h2>
        </div>
        <button
          type="button"
          className="cadence-reflection-drawer-close"
          aria-label="关闭回顾"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className="cadence-reflection-drawer-body cadence-review-body">
        <p className="cadence-reflection-lede cadence-review-lede">
          自己选一个范围，慢慢读原文。是否继续、要不要改变，都由你决定。
        </p>

        <div className="cadence-review-controls">
          <div className="cadence-review-control" role="group" aria-label="回顾对象">
            <span>看什么</span>
            <div className="cadence-review-segments">
              <button
                type="button"
                className={object === 'reflections' ? 'is-active' : ''}
                aria-pressed={object === 'reflections'}
                onClick={() => setObject('reflections')}
              >
                反思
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
            <p className="cadence-review-count" role="status">
              {object === 'reflections' ? '反思' : '锚点'} · {visibleCount} 条
              <span>按写下时间从早到晚</span>
            </p>
            {visibleCount === 0 ? (
              <p className="cadence-review-empty">
                {range === 'all' ? '这个范围里还没有可以回顾的记录。' : '这个时间范围里没有写下或创建的内容，可以换一个范围。'}
              </p>
            ) : object === 'reflections' ? (
              <ol className="cadence-review-list">
                {visibleReflections.map((entry) => (
                  <li key={entry.id}>
                    <article className="cadence-review-item">
                      <header className="cadence-review-item-head">
                        <span>反思</span>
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
                        <span>锚点</span>
                        <span className={`cadence-status-badge ${anchorStatusClass(anchor.status)}`}>{anchor.status}</span>
                        <time dateTime={anchor.createdAt}>{formatReviewTime(anchor.createdAt)}</time>
                      </header>
                      <p className="cadence-review-text">{anchor.body}</p>
                      <footer className="cadence-review-item-foot">
                        <span>
                          {anchor.statusChangedAt
                            ? `状态最近修改于 ${formatReviewTime(anchor.statusChangedAt)}`
                            : '状态还没有手动修改过'}
                        </span>
                        {anchor.reflection?.archivedAt && <span className="cadence-archived-note">来源反思已归档</span>}
                      </footer>
                    </article>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
