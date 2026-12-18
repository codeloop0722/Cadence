import * as React from 'react';
import { ApiError, apiRequest } from '../../../packages/web-client/src/api';
import { ANCHOR_STATUSES, AnchorStatus, anchorStatusClass } from './reflection-status';

interface ReflectionOverviewProps {
  apiBase: string;
  token: string | null;
}

type OverviewRange = 'all' | '7d' | '30d';

interface ReflectionOverviewData {
  range: OverviewRange;
  since: string | null;
  current: {
    reflections: number;
    anchors: number;
    unboundAnchors: number;
    statuses: Record<AnchorStatus, number>;
  };
  period: {
    newReflections: number;
    newAnchors: number;
    statusChangedAnchors: number;
  };
  archived: {
    reflections: number;
    anchors: number;
  };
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
  return '暂时没能读到概览，请稍后再试。';
}

export function ReflectionOverview({ apiBase, token }: ReflectionOverviewProps) {
  const [range, setRange] = React.useState<OverviewRange>('all');
  const [data, setData] = React.useState<ReflectionOverviewData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [reloadNonce, setReloadNonce] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<ReflectionOverviewData>(
      apiBase,
      `${REFLECTION_API}/overview?range=${range}`,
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
    <section className="cadence-overview" aria-labelledby="cadence-overview-title" aria-busy={loading}>
      <header className="cadence-overview-head">
        <div>
          <h2 id="cadence-overview-title">概览</h2>
          <p className="cadence-overview-sub">按时间看看写下的记录和锚点当前的状态。</p>
        </div>
        <div className="cadence-overview-ranges" role="group" aria-label="时间范围">
          {RANGE_OPTIONS.map((option) => (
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
        <p className="cadence-overview-loading" role="status">正在读取概览…</p>
      )}

      {visible && (
        <>
          <div className="cadence-overview-grid">
            <section className="cadence-overview-card" aria-labelledby="cadence-overview-records-title">
              <h3 id="cadence-overview-records-title">记录与关联</h3>
              <dl className="cadence-overview-metrics">
                <div className="cadence-overview-metric">
                  <dt>反思总数</dt>
                  <dd>{visible.current.reflections}<span>条</span></dd>
                </div>
                <div className="cadence-overview-metric">
                  <dt>锚点总数</dt>
                  <dd>{visible.current.anchors}<span>条</span></dd>
                </div>
                <div className="cadence-overview-metric">
                  <dt>未关联反思的锚点</dt>
                  <dd>{visible.current.unboundAnchors}<span>条</span></dd>
                </div>
              </dl>
              <p className="cadence-overview-archived">
                <span>已归档</span>
                <strong>{visible.archived.reflections} 条反思</strong>
                <strong>{visible.archived.anchors} 条锚点</strong>
              </p>
            </section>

            <section className="cadence-overview-card" aria-labelledby="cadence-overview-status-title">
              <div className="cadence-overview-card-head">
                <h3 id="cadence-overview-status-title">锚点当前状态</h3>
                <span>这 {visible.current.anchors} 条活跃锚点</span>
              </div>
              <ul className="cadence-overview-status-list">
                {ANCHOR_STATUSES.map((status) => (
                  <li key={status}>
                    <span className={`cadence-status-badge ${anchorStatusClass(status)}`}>{status}</span>
                    <strong>{visible.current.statuses[status]}</strong>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="cadence-overview-card cadence-overview-period" aria-labelledby="cadence-overview-period-title">
            <h3 id="cadence-overview-period-title">周期小结 · {RANGE_NAMES[visible.range]}</h3>
            <dl className="cadence-overview-period-list">
              <div>
                <dt>新增反思</dt>
                <dd>{visible.period.newReflections}<span>条</span></dd>
              </div>
              <div>
                <dt>新增锚点</dt>
                <dd>{visible.period.newAnchors}<span>条</span></dd>
              </div>
              <div>
                <dt>最近有状态修改的锚点</dt>
                <dd>{visible.period.statusChangedAnchors}<span>条</span></dd>
              </div>
            </dl>
          </section>

          <details className="cadence-overview-explainer">
            <summary>如何统计</summary>
            <p>
              活跃数字不含已归档记录，并可按写下时间查看范围；新增按创建时间，最近修改过状态按最近一次手动修改时间。
              这里只统计当前保存的记录，不代表完整历史趋势。
            </p>
          </details>
        </>
      )}
    </section>
  );
}
