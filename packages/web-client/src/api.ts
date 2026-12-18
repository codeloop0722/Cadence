export interface User {
  id: string;
  username: string;
}

export interface SetupStatus {
  setupRequired: boolean;
  authenticated: boolean;
  user: User | null;
  setupCredentialFile?: string;
}

export interface SessionResponse {
  tokenType: 'Bearer';
  token: string;
  expiresAt: string;
  user: User;
}

export interface RevealedCredential {
  credential: string;
  createdAt: string | null;
  filePath: string;
}

export interface SlotDescriptor {
  slot: string;
  moduleId: string;
  id: string;
  label: string;
  title: string;
  description: string;
  order: number;
}

export interface SlotListResponse {
  slots: SlotDescriptor[];
}

export interface BackupSummary {
  id: string;
  filename: string;
  createdAt: string;
  sizeBytes: number;
  source: 'backup' | 'pre-restore';
}

export interface BackupListResponse {
  backups: BackupSummary[];
  schedule: {
    intervalMs: number;
    retentionCount: number;
    running: boolean;
  };
}

export interface BackupCreateResponse {
  backup: Omit<BackupSummary, 'source'> & {
    kind: 'manual';
    sha256: string;
    databases: Array<{
      kind: 'core' | 'module' | 'orphan';
      id: string;
      path: string;
      sizeBytes: number;
      sha256: string;
    }>;
  };
}

export interface RestoreResponse {
  restored: true;
  reloginRequired: true;
  preRestoreBackup: {
    id: string;
    filename: string;
    createdAt: string;
    sha256: string;
  };
  orphaned: Array<{
    moduleId: string;
    originalDataFile: string;
    orphanedTo: string;
  }>;
}

const TOKEN_STORAGE_KEY = 'cadence.auth.token.v1';

export class ApiError extends Error {
  code: string;
  status: number;
  retryAfterSeconds: number | null;

  constructor(code: string, message: string, status: number, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function readStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // The in-memory token still works for this visit if storage is unavailable.
  }
}

export function clearStoredToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Nothing else to clear.
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  headers?: Record<string, string>;
}

async function requestWithErrors(
  apiBase: string,
  path: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${apiBase.replace(/\/+$/, '')}${path}`, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new ApiError('NETWORK_TIMEOUT', 'Cadence 本机服务响应超时，请稍后重试。', 0);
    }
    throw new ApiError(
      'NETWORK_ERROR',
      '无法连接 Cadence 本机服务。请确认 DSH 中的 Cadence 插件已启用，或以独立模式启动服务。',
      0,
    );
  }

  if (!response.ok) {
    const text = await response.text();
    let payload: unknown = null;
    if (text.length > 0) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }
    const error = (payload as { error?: { code?: unknown; message?: unknown } } | null)?.error;
    const code = typeof error?.code === 'string' ? error.code : 'HTTP_ERROR';
    const message = typeof error?.message === 'string' ? error.message : `Cadence 本机服务返回了错误（${response.status}）。`;
    const retryRaw = response.headers.get('Retry-After');
    const retryAfterSeconds = retryRaw !== null && Number.isFinite(Number(retryRaw)) ? Number(retryRaw) : null;
    throw new ApiError(code, message, response.status, retryAfterSeconds);
  }
  return response;
}

export async function apiRequest<T>(apiBase: string, path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...(options.headers ?? {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const response = await requestWithErrors(
    apiBase,
    path,
    {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    },
    10_000,
  );
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let payload: unknown = null;
  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  return payload as T;
}

export async function downloadBackup(apiBase: string, token: string | null, filename: string): Promise<Blob> {
  const response = await requestWithErrors(
    apiBase,
    `/api/v1/backups/${encodeURIComponent(filename)}/download`,
    {
      method: 'GET',
      headers: { Accept: 'application/zip', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    },
    30_000,
  );
  return response.blob();
}

export async function restoreBackup(apiBase: string, token: string | null, file: File): Promise<RestoreResponse> {
  const response = await requestWithErrors(
    apiBase,
    '/api/v1/restore',
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/zip',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: file,
    },
    120_000,
  );
  return (await response.json()) as RestoreResponse;
}

export async function restoreFirstRunBackup(
  apiBase: string,
  credential: string,
  file: File,
): Promise<RestoreResponse> {
  const response = await requestWithErrors(
    apiBase,
    '/local/restore',
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/zip',
        'X-Cadence-Setup-Credential': credential,
        'X-Cadence-Setup-Restore': '1',
      },
      body: file,
    },
    120_000,
  );
  return (await response.json()) as RestoreResponse;
}
