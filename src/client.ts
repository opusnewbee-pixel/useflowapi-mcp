/**
 * HTTP client for UseFlowAPI `/v1` REST endpoints (Node 20+ Web Fetch API).
 * Reads `USEFLOWAPI_API_KEY` (fallback `FLOWAPI_API_KEY`) and optional
 * `USEFLOWAPI_BASE_URL` (fallback `FLOWAPI_BASE_URL`, default `https://useflowapi.com`).
 */

export const DEFAULT_BASE_URL = 'https://useflowapi.com';
export const GET_API_KEY_URL =
  'https://useflowapi.com/mcp?utm_source=npm&utm_medium=useflowapi-mcp&utm_campaign=b2d-mcp';
export const MAX_LONG_POLL_SECONDS = 30;

export interface UseFlowApiClientOptions {
  apiKey?: string;
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  userAgent?: string;
}

export interface UseFlowApiErrorPayload {
  error: {
    code: string;
    message: string;
    action: string;
    retryable: boolean;
    request_id?: string;
    retry_after_seconds?: number;
    hint?: string;
  };
  [key: string]: unknown;
}

export interface UseFlowApiResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T;
  requestId?: string;
  retryAfterSeconds?: number;
  idempotentReplayed?: boolean;
}

export interface GenerationReference {
  role?: string;
  url?: string;
  file_id?: string;
}

export interface GenerationInput {
  type?: 'text' | 'image' | 'reference';
  prompt?: string;
  references?: GenerationReference[];
}

export interface GenerationRequestBody {
  model: string;
  input: GenerationInput;
  parameters?: Record<string, unknown>;
  webhook_url?: string;
}

export function normalizeBaseUrl(raw?: string): string {
  const value = (raw || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(
      `Invalid USEFLOWAPI_BASE_URL: "${value}" is not a valid URL.`
    );
  }
  const isLocal =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '::1';
  if (
    parsed.protocol !== 'https:' &&
    !(parsed.protocol === 'http:' && isLocal)
  ) {
    throw new Error(
      `USEFLOWAPI_BASE_URL must use https:// (or http://localhost for local dev); got "${parsed.protocol}".`
    );
  }
  if (parsed.search || parsed.hash) {
    throw new Error(
      'USEFLOWAPI_BASE_URL must not contain query parameters or fragments.'
    );
  }
  return value;
}

export function resolveApiKeyFromEnv(
  env: Record<string, string | undefined> = process.env
): string | undefined {
  const key = (
    env.USEFLOWAPI_API_KEY ||
    env.FLOWAPI_API_KEY ||
    env.FLOWAPI_KEY ||
    ''
  ).trim();
  return key || undefined;
}

export function resolveBaseUrlFromEnv(
  env: Record<string, string | undefined> = process.env
): string | undefined {
  const url = (env.USEFLOWAPI_BASE_URL || env.FLOWAPI_BASE_URL || '').trim();
  return url || undefined;
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const n = Number(header.trim());
  if (Number.isFinite(n) && n >= 0) return Math.ceil(n);
  return undefined;
}

function hintForError(
  status: number,
  code?: string,
  retryAfterSeconds?: number
): string | undefined {
  if (status === 401 || code === 'FLOW_UNAUTHORIZED') {
    return `Set USEFLOWAPI_API_KEY to a valid flow_sk_live_ or flow_sk_test_ key. Create one at ${GET_API_KEY_URL}`;
  }
  if (status === 402 || code === 'FLOW_INSUFFICIENT_BALANCE') {
    return `Top up your prepaid USD balance or switch to a $0 flow_sk_test_ key (${GET_API_KEY_URL}).`;
  }
  if (
    status === 429 ||
    code === 'FLOW_RATE_LIMITED' ||
    code === 'FLOW_TOO_MANY_RUNNING_JOBS'
  ) {
    const waitHint = retryAfterSeconds
      ? `Wait ${retryAfterSeconds}s and retry`
      : 'Back off briefly and retry';
    return `${waitHint}. Reuse the same idempotency_key when retrying so you are never charged twice.`;
  }
  return undefined;
}

function normalizeErrorPayload(
  status: number,
  raw: unknown,
  requestId?: string,
  retryAfterSeconds?: number
): UseFlowApiErrorPayload {
  const errObj =
    raw &&
    typeof raw === 'object' &&
    'error' in raw &&
    (raw as { error?: unknown }).error &&
    typeof (raw as { error?: unknown }).error === 'object'
      ? ((raw as { error: Record<string, unknown> }).error ?? {})
      : {};

  const code =
    typeof errObj.code === 'string' && errObj.code
      ? errObj.code
      : status === 401
        ? 'FLOW_UNAUTHORIZED'
        : status === 402
          ? 'FLOW_INSUFFICIENT_BALANCE'
          : status === 429
            ? 'FLOW_RATE_LIMITED'
            : status === 404
              ? 'FLOW_NOT_FOUND'
              : 'FLOW_REQUEST_FAILED';

  const message =
    typeof errObj.message === 'string' && errObj.message
      ? errObj.message
      : `UseFlowAPI request failed with HTTP ${status}.`;

  const action =
    typeof errObj.action === 'string' && errObj.action
      ? errObj.action
      : status === 402
        ? 'add_funds'
        : status === 429 || status >= 500
          ? 'retry_later'
          : 'fix_request';

  const retryable =
    typeof errObj.retryable === 'boolean'
      ? errObj.retryable
      : status === 429 || status >= 500;

  const hint = hintForError(status, code, retryAfterSeconds);

  return {
    error: {
      code,
      message,
      action,
      retryable,
      ...(typeof errObj.request_id === 'string'
        ? { request_id: errObj.request_id }
        : requestId
          ? { request_id: requestId }
          : {}),
      ...(retryAfterSeconds !== undefined
        ? { retry_after_seconds: retryAfterSeconds }
        : {}),
      ...(hint ? { hint } : {}),
    },
  };
}

function missingKeyResult(): UseFlowApiResult<UseFlowApiErrorPayload> {
  return {
    ok: false,
    status: 401,
    data: {
      error: {
        code: 'FLOW_UNAUTHORIZED',
        message:
          'USEFLOWAPI_API_KEY is not set. Pass a UseFlowAPI key (flow_sk_live_… or flow_sk_test_…) via USEFLOWAPI_API_KEY.',
        action: 'fix_request',
        retryable: false,
        hint: `Create a $0 test key or live key at ${GET_API_KEY_URL} and set USEFLOWAPI_API_KEY.`,
      },
    },
  };
}

export class UseFlowApiClient {
  readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly userAgent: string;

  constructor(options: UseFlowApiClientOptions = {}) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.apiKey = options.apiKey?.trim() || undefined;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    this.userAgent = options.userAgent ?? '@useflowapi/mcp/0.1.0';
  }

  hasApiKey(): boolean {
    return Boolean(this.apiKey);
  }

  private async request<
    T extends Record<string, unknown> = Record<string, unknown>,
  >(
    method: 'GET' | 'POST',
    path: string,
    opts: {
      auth: 'required' | 'optional';
      json?: unknown;
      headers?: Record<string, string>;
    }
  ): Promise<UseFlowApiResult<T | UseFlowApiErrorPayload>> {
    if (opts.auth === 'required' && !this.apiKey) {
      return missingKeyResult();
    }

    const headers = new Headers(opts.headers);
    headers.set('accept', 'application/json');
    headers.set('user-agent', this.userAgent);
    if (this.apiKey) {
      headers.set('authorization', `Bearer ${this.apiKey}`);
    }

    let body: string | undefined;
    if (opts.json !== undefined) {
      body = JSON.stringify(opts.json);
      headers.set('content-type', 'application/json');
    }

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        body,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Network error calling UseFlowAPI';
      return {
        ok: false,
        status: 0,
        data: {
          error: {
            code: 'FLOW_NETWORK_ERROR',
            message: `Could not reach ${this.baseUrl}: ${msg}`,
            action: 'retry_later',
            retryable: true,
            hint: 'Check network connectivity and USEFLOWAPI_BASE_URL. Reuse the same idempotency_key when retrying.',
          },
        },
      };
    }

    const requestId = response.headers.get('x-request-id') || undefined;
    const retryAfterSeconds = parseRetryAfter(
      response.headers.get('retry-after')
    );
    const idempotentReplayed =
      response.headers.get('idempotent-replayed') === 'true';

    let parsed: unknown = null;
    try {
      const text = await response.text();
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        requestId,
        retryAfterSeconds,
        idempotentReplayed,
        data: normalizeErrorPayload(
          response.status,
          parsed,
          requestId,
          retryAfterSeconds
        ),
      };
    }

    return {
      ok: true,
      status: response.status,
      requestId,
      retryAfterSeconds,
      idempotentReplayed,
      data: (parsed && typeof parsed === 'object' ? parsed : {}) as T,
    };
  }

  /** GET /v1/models (public, no API key required). */
  async listModels(type?: 'image' | 'video') {
    const res = await this.request<{
      object?: string;
      data?: Array<Record<string, unknown>>;
    }>('GET', '/v1/models', { auth: 'optional' });
    if (
      res.ok &&
      type &&
      Array.isArray((res.data as { data?: unknown }).data)
    ) {
      const payload = res.data as {
        object?: string;
        data: Array<Record<string, unknown>>;
      };
      return {
        ...res,
        data: {
          ...payload,
          data: payload.data.filter((m) => m.type === type),
        },
      };
    }
    return res;
  }

  /** POST /v1/quotes */
  async quote(body: GenerationRequestBody) {
    return this.request('POST', '/v1/quotes', {
      auth: 'required',
      json: body,
    });
  }

  /** POST /v1/generations */
  async createGeneration(body: GenerationRequestBody, idempotencyKey: string) {
    return this.request('POST', '/v1/generations', {
      auth: 'required',
      json: body,
      headers: { 'idempotency-key': idempotencyKey },
    });
  }

  /** GET /v1/jobs/{id} */
  async getJob(jobId: string) {
    return this.request('GET', `/v1/jobs/${encodeURIComponent(jobId)}`, {
      auth: 'required',
    });
  }

  /** GET /v1/jobs/{id}/status?wait={seconds} (0..30s server long-poll). */
  async waitJobStatus(jobId: string, waitSeconds: number) {
    const clamped = Math.max(0, Math.min(MAX_LONG_POLL_SECONDS, waitSeconds));
    const qs = new URLSearchParams({ wait: String(clamped) }).toString();
    return this.request(
      'GET',
      `/v1/jobs/${encodeURIComponent(jobId)}/status?${qs}`,
      { auth: 'required' }
    );
  }
}
