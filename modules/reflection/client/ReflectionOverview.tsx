import * as React from 'react';
import { ApiError, apiRequest } from '../../../packages/web-client/src/api';
import { formatCadenceDate } from '../../../packages/web-client/src/format-date';
import { ANCHOR_STATUSES, AnchorStatus, anchorStatusClass } from './reflection-status';
import { ChevronDownIcon } from './ui-icons';

interface ReflectionOverviewProps {
  apiBase: string;
  token: string | null;
}

type OverviewRange = 'all' | '7d' | '30d';

interface TrackingAnchor {
  id: string;
  reflectionId: string | null;
  body: string;
  versionNo: number;
  createdAt: string;
  status: AnchorStatus;
  statusChangedAt: string | null;
  reflection: {
    id: string;
    body: string;
    archivedAt: string | null;
  } | null;
}

interface ReflectionTrackingData {
  range: OverviewRange;
  since: string | null;
  summary: {
    activeAnchors: number;
    statuses: Record<AnchorStatus, number>;
    statusChangedInRange: number;
  };
  anchors: TrackingAnchor[];
}

const REFLECTION_API = '/api/v1/m/reflection';
const RANGE_OPTIONS: Array<{ value: OverviewRange; label: string }> = [
  { value: 'all', label: '全部' },
  { value: '7d', label: '最近7天' },
  { value: '30d', label: '最近30天' },
];
const RANGE_NAMES: Record<OverviewRange, string> = {
  all: '全部时间',
  '7d': '最近7天',
  '30d': '最近30天',
};

function messageOf(caught: unknown): string {
  if (caught instanceof ApiError || caught instanceof Error) return caught.message;
  return '暂时没能读到锚点现状，请稍后再试。';
}

function excerpt(value: string, length: number): string {
  const singleLine = value.replace(/\s+/g, ' ').trim();
  return singleLine.length > length ? `${singleLine.slice(0, length)}…` : singleLine;
}

export function ReflectionOverview({ apiBase, token }: ReflectionOverviewProps) {
  const [range, setRange] = React.useState<OverviewRange>('all');
  const [data, setData] = React.useState<ReflectionTrackingData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [reloadNonce, setReloadNonce] = React.useState(0);
  const [rangesOpen, setRangesOpen] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<ReflectionTrackingData>(
      apiBase,
      `${REFLECTION_API}/tracking?range=${range}`,
      { token },
    )
      .then((result) => {
        if (!active) return;
        setData(result);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setError(messageOf(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [apiBase, token, range, reloadNonce]);

  const visible = data && data.range === range ? data : null;

  return (
    <section className="cadence-overview cadence-tracking" aria-labelledby="cadence-overview-title" aria-busy={loading}>
      <header className="cadence-overview-head cadence-tracking-head">
        <h2 id="cadence-overview-title">锚点追踪</h2>
        <div className="cadence-overview-range-picker">
          <button
            type="button"
            className="cadence-overview-range-toggle"
            aria-label="选择锚点追踪时间范围"
            aria-expanded={rangesOpen}
            aria-controls="cadence-overview-ranges"
            onClick={() => setRangesOpen((open) => !open)}
          >
            <span>{RANGE_NAMES[range]}</span>
            <ChevronDownIcon size={14} />
          </button>
          {rangesOpen && (
            <div id="cadence-overview-ranges" className="cadence-segmented cadence-overview-range-options" role="group" aria-label="时间范围">
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={range === option.value ? 'is-active' : ''}
                  aria-pressed={range === option.value}
                  onClick={() => {
                    setRange(option.value);
                    setRangesOpen(false);
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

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

      {!visible && loading && (
        <p className="cadence-overview-loading" role="status">正在读取锚点现状…</p>
      )}

      {visible && (
        <>
          <p className="cadence-tracking-lead">
            <strong>{visible.summary.activeAnchors}</strong> 个进行中的锚点
            <span aria-hidden="true"> · </span>
            <strong>{visible.summary.statusChangedInRange}</strong> 个锚点状态有更新
          </p>

          <div className="cadence-tracking-board" aria-label="锚点当前状态">
            {ANCHOR_STATUSES.map((status) => {
              const anchors = visible.anchors.filter((anchor) => anchor.status === status);
              return (
                <section
                  key={status}
                  className={`cadence-tracking-column ${anchorStatusClass(status)}`}
                  aria-labelledby={`cadence-tracking-${status}`}
                >
                  <header className="cadence-tracking-column-head">
                    <h3 id={`cadence-tracking-${status}`}>{status}</h3>
                    <strong>{visible.summary.statuses[status]}</strong>
                  </header>
                  {anchors.length > 0 ? (
                    <ul className="cadence-tracking-anchor-list">
                      {anchors.map((anchor) => (
                        <li key={anchor.id}>
                          <p className="cadence-tracking-anchor-text">{excerpt(anchor.body, 76)}</p>
                          <div className="cadence-tracking-anchor-meta">
                            <time dateTime={anchor.statusChangedAt ?? anchor.createdAt}>
                              {formatCadenceDate(anchor.statusChangedAt ?? anchor.createdAt)}
                            </time>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="cadence-tracking-empty">这里还空着。</p>
                  )}
                </section>
              );
            })}
          </div>

        </>
      )}
    </section>
  );
}
