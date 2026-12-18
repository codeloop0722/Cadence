import * as React from 'react';
import { apiRequest } from '../../../packages/web-client/src/api';
import { AnchorStatus, anchorStatusClass } from './reflection-status';

const REFLECTION_API = '/api/v1/m/reflection';
const MAX_QUERY_CHARS = 200;

export interface ReflectionSearchResult {
  kind: 'reflection' | 'anchor';
  id: string;
  snippet: string;
  createdAt: string;
  updatedAt: string;
  reflectionId?: string;
  versionNo?: number;
  status?: AnchorStatus;
  statusChangedAt?: string | null;
  sourceArchived?: boolean;
}

interface ReflectionSearchResponse {
  query: string;
  results: ReflectionSearchResult[];
}

interface ReflectionSearchProps {
  apiBase: string;
  token: string | null;
  onOpenReflection: (reflectionId: string) => void;
  onOpenAnchor: (anchorId: string) => void;
  embedded?: boolean;
  onNavigate?: () => void;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '这次搜索没有完成，请重试。';
}

function formatSearchTime(value: string): string {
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

/** Mark only the literal occurrence; never turn a search term into HTML. */
function markedSnippet(snippet: string, query: string): React.ReactNode {
  if (!query) return snippet;
  const lowerSnippet = snippet.toLocaleLowerCase();
  const lowerQuery = query.toLocaleLowerCase();
  const index = lowerSnippet.indexOf(lowerQuery);
  if (index < 0) return snippet;
  return (
    <>
      {snippet.slice(0, index)}
      <mark>{snippet.slice(index, index + query.length)}</mark>
      {snippet.slice(index + query.length)}
    </>
  );
}

/**
 * Compact shell search. It displays only excerpts returned by the module API;
 * opening a result hands the exact id to the existing list/drawer for location.
 */
export function ReflectionSearch({
  apiBase,
  token,
  onOpenReflection,
  onOpenAnchor,
  embedded = false,
  onNavigate,
}: ReflectionSearchProps) {
  const [input, setInput] = React.useState('');
  const [response, setResponse] = React.useState<ReflectionSearchResponse | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [expanded, setExpanded] = React.useState(false);
  const requestRef = React.useRef(0);
  const toggleRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const tokenRef = token;
  const trimmed = input.trim();
  const visible = embedded || expanded;

  React.useEffect(() => () => { requestRef.current += 1; }, []);
  React.useEffect(() => {
    if (expanded) inputRef.current?.focus();
  }, [expanded]);
  React.useEffect(() => {
    if (!expanded || embedded) return undefined;
    function onPointerDown(event: PointerEvent) {
      const target = event.target instanceof Node ? event.target : null;
      if (target && (toggleRef.current?.contains(target) || panelRef.current?.contains(target))) return;
      requestRef.current += 1;
      setInput('');
      setResponse(null);
      setError('');
      setLoading(false);
      setExpanded(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      requestRef.current += 1;
      setInput('');
      setResponse(null);
      setError('');
      setLoading(false);
      setExpanded(false);
      toggleRef.current?.focus();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [embedded, expanded]);

  async function runSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError('');
    if (!trimmed) {
      setResponse({ query: '', results: [] });
      return;
    }
    if ([...trimmed].length > MAX_QUERY_CHARS) {
      setResponse(null);
      setError(`搜索词最多 ${MAX_QUERY_CHARS} 个字符，请缩短后再搜。`);
      return;
    }
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      const result = await apiRequest<ReflectionSearchResponse>(
        apiBase,
        `${REFLECTION_API}/search?q=${encodeURIComponent(trimmed)}`,
        { token: tokenRef },
      );
      if (requestId === requestRef.current) setResponse(result);
    } catch (caught) {
      if (requestId === requestRef.current) {
        setResponse(null);
        setError(messageOf(caught));
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }

  function clearSearch() {
    requestRef.current += 1;
    setInput('');
    setResponse(null);
    setError('');
    setLoading(false);
  }

  function openResult(result: ReflectionSearchResult) {
    clearSearch();
    setExpanded(false);
    onNavigate?.();
    if (result.kind === 'anchor') onOpenAnchor(result.id);
    else onOpenReflection(result.kind === 'reflection' ? result.id : result.reflectionId ?? '');
  }

  return (
    <>
      {!embedded && (
        <button
          ref={toggleRef}
          type="button"
          className={`cadence-reflection-search-toggle${expanded ? ' is-active' : ''}`}
          aria-expanded={expanded}
          aria-controls="cadence-reflection-search-panel"
          onClick={() => {
            if (expanded) clearSearch();
            setExpanded(!expanded);
          }}
        >
          {expanded ? '收起搜索' : '搜索'}
        </button>
      )}
      {visible && (
        <section
          ref={panelRef}
          id="cadence-reflection-search-panel"
          className="cadence-reflection-search"
          aria-label="搜索反思和锚点"
        >
          <form role="search" onSubmit={(event) => void runSearch(event)}>
            <label htmlFor="cadence-reflection-search-input" className="cadence-visually-hidden">
              搜索反思和锚点
            </label>
            <div className="cadence-reflection-search-row">
              <input
                ref={inputRef}
                id="cadence-reflection-search-input"
                type="search"
                value={input}
                placeholder="搜索反思和锚点"
                autoComplete="off"
                onChange={(event) => setInput(event.target.value)}
                disabled={!tokenRef}
              />
              <button
                type="submit"
                className="cadence-button cadence-button-secondary cadence-button-compact"
                disabled={loading || !trimmed || !tokenRef}
              >
                {loading ? '正在搜索…' : '搜索'}
              </button>
              {(input || response || error) && (
                <button
                  type="button"
                  className="cadence-button cadence-button-quiet cadence-button-compact"
                  onClick={clearSearch}
                >
                  清除
                </button>
              )}
            </div>
          </form>
          <p className="cadence-reflection-search-scope">搜索当前正文与锚点当前版本，不含已归档内容。</p>

          {error && <p className="cadence-alert cadence-reflection-error" role="alert">{error}</p>}
          {response && (
            <div className="cadence-reflection-search-results" role="region" aria-label="搜索结果" aria-live="polite">
              <div className="cadence-reflection-search-summary">
                <span>
                  {response.query ? `“${response.query}” · ${response.results.length} 条结果` : '没有输入搜索词。'}
                </span>
              </div>
              {response.results.length > 0 ? (
                <ol className="cadence-reflection-search-list">
                  {response.results.map((result) => (
                    <li key={`${result.kind}:${result.id}`}>
                      <button
                        type="button"
                        className="cadence-reflection-search-result"
                        onClick={() => openResult(result)}
                        aria-label={`${result.kind === 'anchor' ? `打开锚点：${result.snippet}` : `定位反思：${result.snippet}`}`}
                      >
                        <span className="cadence-reflection-search-result-head">
                          <strong>{result.kind === 'anchor' ? '锚点' : '反思'}</strong>
                          {result.kind === 'anchor' && (
                            <>
                              <span>第 {result.versionNo} 版</span>
                              {result.status && (
                                <span className={`cadence-status-badge ${anchorStatusClass(result.status)}`}>{result.status}</span>
                              )}
                              {result.sourceArchived && <span className="cadence-archived-note">来源反思已归档</span>}
                            </>
                          )}
                          <time dateTime={result.updatedAt}>{formatSearchTime(result.updatedAt)}</time>
                        </span>
                        <span className="cadence-reflection-search-snippet">
                          {markedSnippet(result.snippet, response.query)}
                        </span>
                        <span className="cadence-reflection-search-action">
                          {result.kind === 'anchor' ? '打开这个锚点 →' : '在反思列表里定位 →'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : response.query ? (
                <p className="cadence-reflection-search-empty">
                  没有找到“{response.query}”。
                </p>
              ) : null}
            </div>
          )}
        </section>
      )}
    </>
  );
}
