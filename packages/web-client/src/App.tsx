import * as React from 'react';
import {
  apiRequest,
  clearStoredToken,
  downloadBackup,
  readStoredToken,
  restoreBackup,
  restoreFirstRunBackup,
  storeToken,
  type BackupCreateResponse,
  type BackupListResponse,
  type BackupSummary,
  type RestoreResponse,
  type RevealedCredential,
  type SessionResponse,
  type SlotDescriptor,
  type SlotListResponse,
  type SetupStatus,
  type User,
} from './api';
import { moduleWorkspaceFor } from './module-workspaces';
import { formatCadenceDate } from './format-date';

interface CadenceAppProps {
  apiBase: string;
  embedded?: boolean;
}

type Phase = 'loading' | 'setup' | 'login' | 'shell' | 'fatal';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '发生了未预期的错误，请重试。';
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function formatBackupTime(value: string): string {
  return formatCadenceDate(value);
}

function BrandMark() {
  return <span className="cadence-mark" aria-hidden="true">C</span>;
}

function ArrowRightIcon({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function DownloadIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M5 20h14" />
    </svg>
  );
}

function UploadIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 17V6" />
      <path d="m7.5 10.5 4.5-4.5 4.5 4.5" />
      <path d="M5 20h14" />
    </svg>
  );
}

function RefreshIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 11a8 8 0 0 0-14.6-3.6L4 9" />
      <path d="M4 5v4h4" />
      <path d="M4 13a8 8 0 0 0 14.6 3.6L20 15" />
      <path d="M20 19v-4h-4" />
    </svg>
  );
}

function SetupScreen({
  apiBase,
  credentialFile,
  notice,
  onAuthenticated,
  onRestored,
}: {
  apiBase: string;
  credentialFile?: string;
  notice?: string | null;
  onAuthenticated: (session: SessionResponse) => void;
  onRestored: (result: RestoreResponse) => void;
}) {
  const [credential, setCredential] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [revealed, setRevealed] = React.useState<RevealedCredential | null>(null);
  const [revealBusy, setRevealBusy] = React.useState(false);
  const [revealError, setRevealError] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [restoreFile, setRestoreFile] = React.useState<File | null>(null);
  const [restoreConfirming, setRestoreConfirming] = React.useState(false);
  const [restoreBusy, setRestoreBusy] = React.useState(false);
  const [restoreError, setRestoreError] = React.useState('');

  async function reveal() {
    setRevealBusy(true);
    setRevealError('');
    setCopied(false);
    try {
      const result = await apiRequest<RevealedCredential>(apiBase, '/local/setup-credential/reveal', {
        method: 'POST',
        headers: { 'X-Cadence-Setup-Reveal': '1' },
      });
      setRevealed(result);
    } catch (caught) {
      setRevealError(errorMessage(caught));
    } finally {
      setRevealBusy(false);
    }
  }

  async function copyCredential() {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed.credential);
      setCopied(true);
    } catch {
      setRevealError('无法自动复制，请手动选中凭据复制。');
    }
  }

  async function restoreFromBackup() {
    if (!restoreFile) return;
    if (!credential.trim()) {
      setRestoreError('请先填入上方的首次设置凭据。');
      setRestoreConfirming(false);
      return;
    }
    setRestoreBusy(true);
    setRestoreError('');
    try {
      const result = await restoreFirstRunBackup(apiBase, credential, restoreFile);
      onRestored(result);
    } catch (caught) {
      setRestoreConfirming(false);
      setRestoreError(errorMessage(caught));
    } finally {
      setRestoreBusy(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (restoreBusy) return;
    setError('');
    if (password !== confirm) {
      setError('两次输入的密码不一致。');
      return;
    }
    setBusy(true);
    try {
      const session = await apiRequest<SessionResponse>(apiBase, '/setup', {
        method: 'POST',
        body: { credential, username, password },
      });
      onAuthenticated(session);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="cadence-center cadence-auth-center">
      <section className="cadence-auth-screen cadence-auth-screen-setup" aria-labelledby="cadence-setup-title">
        <header className="cadence-auth-head">
          <div className="cadence-auth-brand">
            <BrandMark />
            <span>Cadence</span>
          </div>
          <h1 id="cadence-setup-title">创建你的本机账号</h1>
          <p className="cadence-auth-sub">先取用一次性凭据，再设置登录信息。</p>
        </header>
        {notice && <p className="cadence-alert cadence-alert-success" role="status">{notice}</p>}

        <div className="cadence-credential-box">
          {revealed ? (
            <>
              <p>首次设置凭据</p>
              <div className="cadence-credential-value">
                <code aria-label="首次设置凭据">{revealed.credential}</code>
                <span>
                  <button type="button" className="cadence-button cadence-button-quiet" onClick={copyCredential}>
                    {copied ? '已复制' : '复制'}
                  </button>
                  <button
                    type="button"
                    className="cadence-button cadence-button-quiet"
                    onClick={() => setCredential(revealed.credential)}
                  >
                    填入
                  </button>
                </span>
              </div>
              <p className="cadence-path">数据目录：<code>{revealed.filePath}</code></p>
            </>
          ) : (
            <div className="cadence-credential-value">
              <p style={{ margin: 0 }}>也可以在本机查看。</p>
              <button
                type="button"
                className="cadence-button cadence-button-secondary"
                onClick={reveal}
                disabled={revealBusy || restoreBusy}
              >
                {revealBusy ? '正在读取…' : '查看本机设置凭据'}
              </button>
            </div>
          )}
          {revealError && <p className="cadence-alert" role="alert">{revealError}{credentialFile ? ` 备用文件：${credentialFile}` : ''}</p>}
        </div>

        <details className="cadence-firstrun-restore">
          <summary>已有备份？从备份恢复</summary>
          <p>先填入上方的首次设置凭据，再选择备份文件。</p>
          <label className="cadence-backup-file" htmlFor="cadence-firstrun-restore-file">
            <span>
              {restoreFile
                ? `已选择：${restoreFile.name}（${formatBytes(restoreFile.size)}）`
                : '选择 Cadence 备份文件（.zip）'}
            </span>
            <input
              id="cadence-firstrun-restore-file"
              type="file"
              accept=".zip,application/zip"
              disabled={restoreBusy || busy}
              onChange={(event) => {
                setRestoreFile(event.target.files?.[0] ?? null);
                setRestoreConfirming(false);
                setRestoreError('');
              }}
            />
          </label>
          {restoreConfirming ? (
            <div className="cadence-restore-confirm" role="alertdialog" aria-labelledby="cadence-firstrun-restore-confirm-title">
              <h3 id="cadence-firstrun-restore-confirm-title">确认恢复这份备份？</h3>
              <p>将恢复备份中的账号和数据，当前数据会先另存一份。</p>
              <div className="cadence-backup-toolbar">
                <button
                  type="button"
                  className="cadence-button cadence-button-primary"
                  onClick={() => void restoreFromBackup()}
                  disabled={restoreBusy || busy || !restoreFile}
                >
                  {restoreBusy ? '正在校验、备份并恢复…' : '确认恢复备份'}
                </button>
                <button
                  type="button"
                  className="cadence-button cadence-button-quiet"
                  onClick={() => setRestoreConfirming(false)}
                  disabled={restoreBusy}
                >
                  取消
                </button>
              </div>
            </div>
          ) : (
            <div className="cadence-backup-toolbar">
              <button
                type="button"
                className="cadence-button cadence-button-secondary"
                onClick={() => {
                  if (!credential.trim()) {
                  setRestoreError('请先填入上方的首次设置凭据。');
                    return;
                  }
                  setRestoreError('');
                  setRestoreConfirming(true);
                }}
                disabled={!restoreFile || restoreBusy || busy}
              >
                检查并恢复选中的备份…
              </button>
            </div>
          )}
          {restoreError && <p className="cadence-alert" role="alert">{restoreError}</p>}
        </details>

        <form className="cadence-auth-form" onSubmit={submit} noValidate>
          <div className="cadence-field">
            <label htmlFor="cadence-setup-code">首次设置凭据</label>
            <input
              id="cadence-setup-code"
              className="cadence-code-input"
              value={credential}
              onChange={(event) => setCredential(event.target.value)}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={busy || restoreBusy}
              required
            />
          </div>
          <div className="cadence-field">
            <label htmlFor="cadence-setup-username">用户名</label>
            <input
              id="cadence-setup-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              maxLength={64}
              placeholder="例如：小林"
              disabled={busy || restoreBusy}
              required
            />
            <p className="cadence-hint">1–64 个字符。</p>
          </div>
          <div className="cadence-field">
            <label htmlFor="cadence-setup-password">密码</label>
            <input
              id="cadence-setup-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              placeholder="至少 8 个字符"
              disabled={busy || restoreBusy}
              required
            />
          </div>
          <div className="cadence-field">
            <label htmlFor="cadence-setup-confirm">再次输入密码</label>
            <input
              id="cadence-setup-confirm"
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              placeholder="确认刚才的密码"
              disabled={busy || restoreBusy}
              required
            />
          </div>
          {error && <p className="cadence-alert" role="alert">{error}</p>}
          <button type="submit" className="cadence-button cadence-button-primary cadence-auth-submit" disabled={busy || restoreBusy}>
            {busy ? '正在创建账号…' : '完成设置并进入 Cadence'}
          </button>
        </form>
        <p className="cadence-auth-footnote">设置完成后，这张凭据立即失效。</p>
      </section>
    </main>
  );
}

function LoginScreen({
  apiBase,
  onAuthenticated,
  notice,
}: {
  apiBase: string;
  onAuthenticated: (session: SessionResponse) => void;
  notice?: string | null;
}) {
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const session = await apiRequest<SessionResponse>(apiBase, '/api/v1/auth/login', {
        method: 'POST',
        body: { username, password },
      });
      onAuthenticated(session);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="cadence-center cadence-auth-center">
      <section className="cadence-auth-screen cadence-auth-screen-login" aria-labelledby="cadence-login-title">
        <header className="cadence-auth-head">
          <div className="cadence-auth-brand">
            <BrandMark />
            <span>Cadence</span>
          </div>
          <h1 id="cadence-login-title">欢迎回来</h1>
          <p className="cadence-auth-sub">接着写下今天想留下的东西。</p>
        </header>
        {notice && <p className="cadence-alert cadence-alert-success" role="status">{notice}</p>}
        <form className="cadence-auth-form" onSubmit={submit} noValidate>
          <div className="cadence-field">
            <label htmlFor="cadence-login-username">用户名</label>
            <input
              id="cadence-login-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              disabled={busy}
              required
            />
          </div>
          <div className="cadence-field">
            <label htmlFor="cadence-login-password">密码</label>
            <input
              id="cadence-login-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              disabled={busy}
              required
            />
          </div>
          {error && <p className="cadence-alert" role="alert">{error}</p>}
          <button type="submit" className="cadence-button cadence-button-primary cadence-auth-submit" disabled={busy}>
            {busy ? '正在登录…' : '登录'}
          </button>
        </form>
        <p className="cadence-auth-footnote">仅限本机访问；连续输错会暂时限制登录。</p>
      </section>
    </main>
  );
}

function BackupPanel({
  apiBase,
  token,
  onRestored,
}: {
  apiBase: string;
  token: string | null;
  onRestored: (result: RestoreResponse) => void;
}) {
  const [backups, setBackups] = React.useState<BackupSummary[]>([]);
  const [schedule, setSchedule] = React.useState<BackupListResponse['schedule'] | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<'create' | 'download' | 'restore' | null>(null);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [confirming, setConfirming] = React.useState(false);

  const loadBackups = React.useCallback(async () => {
    try {
      const result = await apiRequest<BackupListResponse>(apiBase, '/api/v1/backups', { token });
      setBackups(result.backups);
      setSchedule(result.schedule);
      setError('');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [apiBase, token]);

  React.useEffect(() => {
    void loadBackups();
  }, [loadBackups]);

  async function createBackup() {
    setBusy('create');
    setError('');
    setNotice('');
    try {
      const { backup } = await apiRequest<BackupCreateResponse>(apiBase, '/api/v1/backups', { method: 'POST', token });
      setNotice(`已创建备份 ${backup.filename}（${formatBytes(backup.sizeBytes)}）。`);
      await loadBackups();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function downloadItem(filename: string) {
    setBusy('download');
    setError('');
    setNotice('');
    try {
      const blob = await downloadBackup(apiBase, token, filename);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`已开始下载 ${filename}。`);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  async function restoreSelected() {
    if (!selectedFile) return;
    setBusy('restore');
    setError('');
    setNotice('');
    try {
      const result = await restoreBackup(apiBase, token, selectedFile);
      onRestored(result);
    } catch (caught) {
      setConfirming(false);
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }

  const hours = schedule ? Math.round((schedule.intervalMs / 3_600_000) * 100) / 100 : null;

  return (
    <div className="cadence-data-page">
      <section className="cadence-data-section cadence-backup-panel" aria-labelledby="cadence-backup-title">
        <div className="cadence-data-head">
          <div>
            <h2 id="cadence-backup-title">备份</h2>
            <p className="cadence-data-desc">
              {schedule && schedule.running
                ? `定时备份每 ${hours} 小时一次，保留最近 ${schedule.retentionCount} 份。`
                : '把数据安稳地留在本机。'}
            </p>
          </div>
          <button
            type="button"
            className="cadence-button cadence-button-primary cadence-data-primary"
            onClick={() => void createBackup()}
            disabled={busy !== null}
          >
            {busy === 'create' ? '正在创建备份…' : '立即备份'}
          </button>
        </div>
        {schedule && !schedule.running && <p className="cadence-backup-schedule" role="status">定时备份未运行。</p>}
        {notice && <p className="cadence-alert cadence-alert-success" role="status">{notice}</p>}
        {error && <p className="cadence-alert" role="alert">{error}</p>}
        <div className="cadence-backup-list-head">
          <h3>备份文件</h3>
          <button
            type="button"
            className="cadence-button cadence-button-quiet cadence-button-compact cadence-data-refresh"
            onClick={() => void loadBackups()}
            disabled={busy !== null || loading}
          >
            <RefreshIcon />
            <span>刷新列表</span>
          </button>
        </div>
        {loading ? (
          <p className="cadence-backup-empty">正在读取备份列表…</p>
        ) : backups.length === 0 ? (
          <p className="cadence-backup-empty">还没有备份。</p>
        ) : (
          <ul className="cadence-backup-list" aria-label="备份文件列表">
            {backups.map((item) => (
              <li key={item.id}>
                <div>
                  <span className="cadence-backup-meta">
                    <strong>{formatBackupTime(item.createdAt)}</strong>
                    <span>{formatBytes(item.sizeBytes)}</span>
                    <em className={item.source === 'pre-restore' ? 'cadence-backup-kind is-pre-restore' : 'cadence-backup-kind'}>
                      {item.source === 'pre-restore' ? '恢复前自动备份' : '备份副本'}
                    </em>
                  </span>
                  <code>{item.filename}</code>
                </div>
                <button
                  type="button"
                  className="cadence-button cadence-button-quiet cadence-button-compact"
                  onClick={() => void downloadItem(item.filename)}
                  disabled={busy !== null}
                  aria-label={`下载 ${item.filename}`}
                >
                  <DownloadIcon />
                  <span>下载</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="cadence-data-section cadence-restore-panel" aria-labelledby="cadence-restore-title">
        <div className="cadence-data-head">
          <div>
            <h2 id="cadence-restore-title">从备份恢复</h2>
            <p className="cadence-data-desc">恢复会替换当前数据，并先自动保存一份恢复前备份。</p>
          </div>
        </div>
        <label className="cadence-backup-file" htmlFor="cadence-restore-file">
          <UploadIcon />
          <span>{selectedFile ? `已选择：${selectedFile.name}（${formatBytes(selectedFile.size)}）` : '选择 Cadence 备份文件（.zip）'}</span>
          <input
            id="cadence-restore-file"
            type="file"
            accept=".zip,application/zip"
            disabled={busy !== null}
            onChange={(event) => {
              setSelectedFile(event.target.files?.[0] ?? null);
              setConfirming(false);
              setError('');
              setNotice('');
            }}
          />
        </label>
        {!confirming ? (
          <div className="cadence-backup-toolbar cadence-data-actions">
            <button
              type="button"
              className="cadence-button cadence-button-secondary"
              onClick={() => setConfirming(true)}
              disabled={!selectedFile || busy !== null}
            >
              检查并恢复选中的备份…
            </button>
          </div>
        ) : (
          <div className="cadence-restore-confirm" role="alertdialog" aria-labelledby="cadence-restore-confirm-title">
            <h3 id="cadence-restore-confirm-title">确认用这份备份替换当前数据？</h3>
            <p>当前数据会先备份；恢复后旧会话失效，需要用备份中的账号重新登录。</p>
            <div className="cadence-backup-toolbar">
              <button
                type="button"
                className="cadence-button cadence-button-primary"
                onClick={() => void restoreSelected()}
                disabled={busy !== null || !selectedFile}
              >
                {busy === 'restore' ? '正在校验、备份并恢复…' : '确认替换当前数据'}
              </button>
              <button
                type="button"
                className="cadence-button cadence-button-quiet"
                onClick={() => setConfirming(false)}
                disabled={busy !== null}
              >
                取消
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function Shell({
  apiBase,
  token,
  user,
  onLogout,
  logoutBusy,
  onRestored,
}: {
  apiBase: string;
  token: string | null;
  user: User;
  onLogout: () => void;
  logoutBusy: boolean;
  onRestored: (result: RestoreResponse) => void;
}) {
  const [slots, setSlots] = React.useState<SlotDescriptor[]>([]);
  const [slotsError, setSlotsError] = React.useState('');
  const [slotsLoaded, setSlotsLoaded] = React.useState(false);
  const [selectedSlotId, setSelectedSlotId] = React.useState<string | null>(null);
  const [showBackups, setShowBackups] = React.useState(false);

  const loadSlots = React.useCallback(async () => {
    if (!token) return;
    try {
      const result = await apiRequest<SlotListResponse>(apiBase, '/api/v1/slots', { token });
      setSlots(result.slots);
      setSlotsError('');
    } catch (caught) {
      setSlotsError(errorMessage(caught));
    } finally {
      setSlotsLoaded(true);
    }
  }, [apiBase, token]);

  React.useEffect(() => {
    void loadSlots();
    const timer = window.setInterval(() => void loadSlots(), 3000);
    return () => window.clearInterval(timer);
  }, [loadSlots]);

  const navSlots = slots.filter((slot) => slot.slot === 'nav.primary');
  const pageSlots = slots.filter((slot) => slot.slot.startsWith('page.'));
  const navigationSlots = [
    ...navSlots,
    ...pageSlots.filter((page) => !navSlots.some((nav) => nav.moduleId === page.moduleId)),
  ];
  const selectedSource = selectedSlotId
    ? slots.find((slot) => slot.id === selectedSlotId) ?? null
    : null;
  const selectedSlot = selectedSource
    ? selectedSource.slot === 'nav.primary'
      ? pageSlots.find((page) => page.moduleId === selectedSource.moduleId) ?? selectedSource
      : selectedSource
    : null;
  const activeSlot = showBackups ? null : selectedSlot;
  const ModuleWorkspace = activeSlot ? moduleWorkspaceFor(activeSlot.moduleId) : null;

  return (
    <div className="cadence-shell">
      <aside className="cadence-sidebar" aria-label="Cadence 侧栏">
        <div className="cadence-brand">
          <BrandMark />
          <div>
            <strong className="cadence-brand-name">Cadence</strong>
            <span className="cadence-brand-sub">给耳语一点节奏</span>
          </div>
        </div>
        <nav className="cadence-nav" aria-label="主导航">
          <p className="cadence-nav-label">我的空间</p>
          <a
            href="#home"
            aria-current={!activeSlot && !showBackups ? 'page' : undefined}
            onClick={(event) => {
              event.preventDefault();
              setSelectedSlotId(null);
              setShowBackups(false);
            }}
          >
            首页
          </a>
          {navigationSlots.map((slot) => (
            <a
              key={slot.id}
              href={`#cadence-slot-${slot.id}`}
              aria-current={!showBackups && selectedSource?.id === slot.id ? 'page' : undefined}
              title={slot.description || slot.title}
              onClick={(event) => {
                event.preventDefault();
                setSelectedSlotId(slot.id);
                setShowBackups(false);
              }}
            >
              {slot.label}
            </a>
          ))}
        </nav>
        <div className="cadence-sidebar-foot">
          <p>当前账号</p>
          <strong>{user.username}</strong>
          <button
            type="button"
            className="cadence-button cadence-button-quiet"
            aria-current={showBackups ? 'page' : undefined}
            onClick={() => {
              setSelectedSlotId(null);
              setShowBackups(true);
            }}
          >
            数据管理
          </button>
          <button type="button" className="cadence-button cadence-button-quiet" onClick={onLogout} disabled={logoutBusy}>
            {logoutBusy ? '正在退出…' : '退出登录'}
          </button>
        </div>
      </aside>
      <main className="cadence-main">
        <div className="cadence-main-inner">
          {showBackups && (
            <header className="cadence-main-head cadence-main-head-compact">
              <h1>数据管理</h1>
            </header>
          )}
          {activeSlot && !ModuleWorkspace && (
            <header className="cadence-main-head cadence-main-head-compact">
              <h1>{activeSlot.title || activeSlot.label}</h1>
            </header>
          )}
          {slotsError && <p className="cadence-alert" role="status">页面暂时无法刷新：{slotsError}</p>}
          {showBackups ? (
            <BackupPanel apiBase={apiBase} token={token} onRestored={onRestored} />
          ) : activeSlot && ModuleWorkspace ? (
            <ModuleWorkspace apiBase={apiBase} token={token} />
          ) : activeSlot ? (
            <div className="cadence-alert cadence-reflection-error" role="alert">
              <span>这个页面暂时无法打开，请稍后再试。</span>
              <button
                type="button"
                className="cadence-button cadence-button-secondary cadence-button-compact"
                onClick={() => {
                  setSelectedSlotId(null);
                  setShowBackups(false);
                }}
              >
                回到首页
              </button>
            </div>
          ) : (
            <>
              <section className="cadence-home-intro" id="home" aria-labelledby="cadence-welcome-title">
                <p className="cadence-home-greeting">你好，{user.username}</p>
                <h1 id="cadence-welcome-title">从想留下的地方开始</h1>
              </section>
              {navigationSlots.length > 0 ? (
                <section className="cadence-home-modules" aria-label="你的空间">
                  <div className="cadence-home-module-grid">
                    {navigationSlots.map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        className="cadence-home-module-card"
                        onClick={() => {
                          setSelectedSlotId(slot.id);
                          setShowBackups(false);
                        }}
                      >
                        <span className="cadence-home-module-name">{slot.title || slot.label}</span>
                        <span className="cadence-home-module-desc">{slot.description || ''}</span>
                        <span className="cadence-home-module-enter" aria-hidden="true">
                          <ArrowRightIcon />
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ) : slotsLoaded && !slotsError ? (
                <section className="cadence-card cadence-home-empty">
                  <p>还没有可用的模块。</p>
                </section>
              ) : null}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export function CadenceApp({ apiBase, embedded = false }: CadenceAppProps) {
  const [phase, setPhase] = React.useState<Phase>('loading');
  const [user, setUser] = React.useState<User | null>(null);
  const [fatalError, setFatalError] = React.useState('');
  const [credentialFile, setCredentialFile] = React.useState<string | undefined>(undefined);
  const [logoutBusy, setLogoutBusy] = React.useState(false);
  const [restoreNotice, setRestoreNotice] = React.useState<string | null>(null);
  const tokenRef = React.useRef<string | null>(null);

  const bootstrap = React.useCallback(async () => {
    setPhase('loading');
    setFatalError('');
    const stored = readStoredToken();
    tokenRef.current = stored;
    try {
      const status = await apiRequest<SetupStatus>(apiBase, '/setup/status', { token: stored });
      if (status.authenticated && status.user) {
        setUser(status.user);
        setPhase('shell');
        return;
      }
      tokenRef.current = null;
      if (stored) clearStoredToken();
      setCredentialFile(status.setupCredentialFile);
      setPhase(status.setupRequired ? 'setup' : 'login');
    } catch (caught) {
      setFatalError(errorMessage(caught));
      setPhase('fatal');
    }
  }, [apiBase]);

  React.useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  function authenticated(session: SessionResponse) {
    tokenRef.current = session.token;
    storeToken(session.token);
    setUser(session.user);
    setRestoreNotice(null);
    setPhase('shell');
  }

  async function logout() {
    setLogoutBusy(true);
    try {
      await apiRequest<void>(apiBase, '/api/v1/auth/logout', { method: 'POST', token: tokenRef.current });
    } catch {
      // Local logout must not strand the user in a shell with a dead token.
      // A 401 means the server already revoked or expired it; a network error
      // is handled by clearing this client's token and showing the login screen.
    } finally {
      tokenRef.current = null;
      clearStoredToken();
      setUser(null);
      setRestoreNotice(null);
      setPhase('login');
      setLogoutBusy(false);
    }
  }

  function restored(result: RestoreResponse) {
    tokenRef.current = null;
    clearStoredToken();
    setUser(null);
    const orphanNote = result.orphaned.length > 0
      ? ` 另有 ${result.orphaned.length} 个缺失模块的数据已保留。`
      : '';
    setRestoreNotice(
      `恢复完成，请重新登录。恢复前备份：${result.preRestoreBackup.filename}。${orphanNote}`,
    );
    setPhase('login');
  }

  async function restoredFromSetup(result: RestoreResponse) {
    tokenRef.current = null;
    clearStoredToken();
    setUser(null);
    const orphanNote = result.orphaned.length > 0
      ? ` 另有 ${result.orphaned.length} 个缺失模块的数据已保留。`
      : '';
    const summary = `恢复完成，原登录会话已失效。恢复前备份：${result.preRestoreBackup.filename}。${orphanNote}`;
    try {
      const status = await apiRequest<SetupStatus>(apiBase, '/setup/status');
      setCredentialFile(status.setupCredentialFile);
      if (status.setupRequired) {
        setRestoreNotice(`${summary} 备份中没有可用账号，请重新查看凭据并创建账号。`);
        await bootstrap();
      } else {
        setRestoreNotice(`${summary} 请用备份中的账号和密码登录。`);
        setPhase('login');
      }
    } catch (caught) {
      setFatalError(errorMessage(caught));
      setPhase('fatal');
    }
  }

  let content: React.ReactNode;
  if (phase === 'loading') {
    content = (
      <main className="cadence-center">
        <div className="cadence-loading" role="status" aria-live="polite">
          <span className="cadence-spinner" aria-hidden="true" />
          <span>正在连接 Cadence 本机服务…</span>
        </div>
      </main>
    );
  } else if (phase === 'fatal') {
    content = (
      <main className="cadence-center">
        <section className="cadence-fatal" role="alert">
          <BrandMark />
          <p className="cadence-eyebrow">Cadence · 连接未完成</p>
          <h1>无法打开 Cadence</h1>
          <p className="cadence-lede">{fatalError}</p>
          <p><code>{apiBase}</code></p>
          <div className="cadence-actions" style={{ justifyContent: 'center' }}>
            <button type="button" className="cadence-button cadence-button-primary" onClick={() => void bootstrap()}>
              重新连接
            </button>
          </div>
        </section>
      </main>
    );
  } else if (phase === 'setup') {
    content = (
      <SetupScreen
        apiBase={apiBase}
        credentialFile={credentialFile}
        notice={restoreNotice}
        onAuthenticated={authenticated}
        onRestored={(result) => void restoredFromSetup(result)}
      />
    );
  } else if (phase === 'login') {
    content = <LoginScreen apiBase={apiBase} notice={restoreNotice} onAuthenticated={authenticated} />;
  } else if (user) {
    content = (
      <Shell
        apiBase={apiBase}
        token={tokenRef.current}
        user={user}
        onLogout={() => void logout()}
        logoutBusy={logoutBusy}
        onRestored={restored}
      />
    );
  } else {
    content = null;
  }

  return (
    <div className={embedded ? 'cadence-app cadence-app-embedded' : 'cadence-app'}>
      {content}
    </div>
  );
}
