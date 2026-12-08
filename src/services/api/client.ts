import { FetchError, ofetch, type $Fetch, type FetchOptions } from 'ofetch'

import { needsRenewal } from '@/services/api/token'

/**
 * One client for the Laravel API (`/web/v1`, see ../Autox/specs/003-trader-onboarding/api.md):
 * every reply is `{ status, message, data }`, errors included. The client sends the Bearer token
 * and the UI language, unwraps `data` and turns any failure into an {@link ApiError}.
 *
 * It holds no Nuxt state: src/nuxt/plugins/api.ts configures it once, tests configure it with a
 * fake `fetch`. Calls belong in the browser only (event handlers, `onMounted`): the token lives in
 * localStorage, and the pages are pre-rendered without it.
 *
 * The token lasts 60 minutes and is renewed (`auth/refresh`, two weeks from the sign-in): before a
 * request when it has expired or is about to, and once after a `401`, which then retries the
 * request once. One renewal runs at a time, since renewing revokes the token being renewed.
 */

export interface ApiEnvelope<T> {
  status: number
  message: string
  data: T
}

/** What a 403 says about a trader whose account cannot use the platform (`trader.approved`). */
export type TraderAccountStatus =
  'unverified' | 'under_review' | 'rejected' | 'approved' | 'suspended'

export interface ApiConfig {
  /** API host and folder, without `/web/v1` (`/partsx-dashboard` on the test server). */
  baseURL: string
  /** The session's token, even expired: it can be renewed. */
  getToken: () => string | null
  getLocale: () => string
  /**
   * Trades `stale` for a new token and keeps it (`POST auth/refresh`), or rejects with the
   * refusal. Without it a token is never renewed.
   */
  renewToken?: (stale: string) => Promise<string>
  /** The session is over: a 401 the token could not be renewed past (revoked, two weeks gone). */
  onUnauthorized?: () => void
  /** A signed-in call came back 403 with the trader's account status (not approved). */
  onAccountStatus?: (status: TraderAccountStatus, reason: string | null) => void
  /** Tests pass their own; the browser's otherwise. */
  fetch?: typeof globalThis.fetch
}

export class ApiError extends Error {
  /** HTTP status; 0 when the request never got an answer (offline, CORS, timeout). */
  readonly status: number
  /** The business error (`data.code`): `items_not_payable`, `provider_unavailable`… */
  readonly code: string | null
  /** The raw `data` of the error reply. */
  readonly data: unknown
  /** 422 validation errors by field (`data[0]`). */
  readonly fieldErrors: Record<string, string[]>

  constructor(status: number, message: string, data: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
    this.code = isRecord(data) && typeof data.code === 'string' ? data.code : null
    this.fieldErrors = readFieldErrors(data)
  }

  /** A field of `data` (`item_ids`, `retry_after_seconds`, `status_reason`…). */
  field<T = unknown>(key: string): T | undefined {
    return isRecord(this.data) ? (this.data[key] as T | undefined) : undefined
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  /** Arrays go as repeated `key[]` (Laravel): pass `{ 'items[]': [21, 22] }`. */
  query?: Record<string, string | number | boolean | Array<string | number> | null | undefined>
  /** A plain object goes as JSON; FormData as multipart (file uploads). */
  body?: Record<string, unknown> | FormData
  signal?: AbortSignal
  /** Sent as is instead of the session's token, never renewed (`auth/refresh`, `auth/sign-out`). */
  token?: string | null
}

const TRADER_STATUSES: readonly string[] = [
  'unverified',
  'under_review',
  'rejected',
  'approved',
  'suspended',
]

let config: ApiConfig | null = null
let client: $Fetch | null = null
/** The renewal in flight, shared by every call that needs it. */
let renewing: Promise<string> | null = null

export function configureApi(next: ApiConfig): void {
  config = next
  renewing = null
  client = ofetch.create(
    { baseURL: `${next.baseURL.replace(/\/+$/, '')}/web/v1`, retry: 0 },
    next.fetch ? { fetch: next.fetch } : {},
  )
}

/** The whole reply, for the calls whose `message` is shown («تم رفع الإيصال…»). */
export async function apiEnvelope<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiEnvelope<T>> {
  const { client } = configured()
  const send = (token: string | null) =>
    sendWith(token, (headers) =>
      client<ApiEnvelope<T>>(path.replace(/^\/+/, ''), {
        method: options.method ?? 'GET',
        headers: { Accept: 'application/json', ...headers },
        query: options.query ? withoutEmpty(options.query) : undefined,
        body: options.body,
        signal: options.signal,
      } satisfies FetchOptions<'json'>),
    )
  return options.token !== undefined ? send(options.token) : withSession(send)
}

/**
 * A file the API streams only to its owner (invoice documents, return photos): fetched with the
 * token, never put in `<img src>` or a link directly. `url` is the full URL the API gives
 * (`{APP_URL}/web/v1/…`) or a path under `/web/v1`.
 */
export async function apiBlob(url: string, signal?: AbortSignal): Promise<Blob> {
  const { client } = configured()
  return withSession((token) =>
    sendWith(token, (headers) => client(apiPath(url), { headers, responseType: 'blob', signal })),
  )
}

/** `https://host/partsx-dashboard/web/v1/invoices/X/document` → `invoices/X/document`. */
export function apiPath(url: string): string {
  const marker = '/web/v1/'
  const index = url.indexOf(marker)
  return (index >= 0 ? url.slice(index + marker.length) : url).replace(/^\/+/, '')
}

/** The reply's `data`. */
export async function api<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return (await apiEnvelope<T>(path, options)).data
}

function configured(): { config: ApiConfig; client: $Fetch } {
  if (!config || !client) {
    throw new Error('The API client is not configured (src/nuxt/plugins/api.ts).')
  }
  return { config, client }
}

/** One request with `token` and the UI language; a failure comes back as an {@link ApiError}. */
async function sendWith<R>(
  token: string | null,
  request: (headers: Record<string, string>) => Promise<R>,
): Promise<R> {
  const { config } = configured()
  const headers: Record<string, string> = { 'Accept-Language': config.getLocale() }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  try {
    return await request(headers)
  } catch (error) {
    throw toApiError(error, Boolean(token), await blobBody(error))
  }
}

/**
 * A file request gets its error reply as a Blob too: its JSON envelope is read, so the server's
 * message («لا يوجد ملف محفوظ لهذا المستند.») is what the trader sees.
 */
async function blobBody(error: unknown): Promise<unknown> {
  const data: unknown = error instanceof FetchError ? error.data : undefined
  // Duck-typed: the fetch implementation's Blob need not be this window's.
  if (!isBlob(data) || !data.type.includes('json')) {
    return undefined
  }
  try {
    return JSON.parse(await data.text()) as unknown
  } catch {
    return undefined
  }
}

/**
 * Sends with the session's token, renewed first when it has expired or is about to. A `401` is
 * renewed past once and the request sent again; a second one, or a refused renewal, ends the
 * session.
 */
async function withSession<R>(send: (token: string | null) => Promise<R>): Promise<R> {
  const { config } = configured()
  let token = config.getToken()
  let renewed = false
  if (token && config.renewToken && needsRenewal(token)) {
    token = await renew(token)
    renewed = true
  }
  try {
    return await send(token)
  } catch (error) {
    if (!token || !isUnauthorized(error)) {
      throw error
    }
    if (renewed || !config.renewToken) {
      config.onUnauthorized?.()
      throw error
    }
  }
  const fresh = await renew(token)
  try {
    return await send(fresh)
  } catch (error) {
    if (isUnauthorized(error)) {
      config.onUnauthorized?.()
    }
    throw error
  }
}

/** One renewal at a time: the calls that need one meanwhile share it. */
function renew(stale: string): Promise<string> {
  renewing ??= renewOnce(stale).finally(() => {
    renewing = null
  })
  return renewing
}

async function renewOnce(stale: string): Promise<string> {
  const { config } = configured()
  try {
    return await config.renewToken!(stale)
  } catch (error) {
    if (isUnauthorized(error)) {
      config.onUnauthorized?.()
    }
    throw error
  }
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

function isBlob(value: unknown): value is Blob {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Blob).text === 'function' &&
    typeof (value as Blob).type === 'string'
  )
}

/** `readBody` stands in for the reply's body when it could not be parsed as it came. */
function toApiError(error: unknown, signedIn: boolean, readBody?: unknown): ApiError {
  if (error instanceof ApiError) {
    return error
  }
  if (!(error instanceof FetchError) || !error.response) {
    const message = error instanceof Error ? error.message : String(error)
    return new ApiError(0, message)
  }
  const status = error.response.status
  const body: unknown = readBody ?? error.data
  const message =
    isRecord(body) && typeof body.message === 'string' ? body.message : error.response.statusText
  const data = isRecord(body) ? body.data : null
  const apiError = new ApiError(status, message, data)

  const accountStatus = apiError.field<string>('status')
  if (signedIn && status === 403 && accountStatus && TRADER_STATUSES.includes(accountStatus)) {
    config?.onAccountStatus?.(
      accountStatus as TraderAccountStatus,
      apiError.field<string | null>('status_reason') ?? null,
    )
  }
  return apiError
}

/** Leaves out unset parameters (`null`, `undefined`, `''`): Laravel would read them as empty. */
function withoutEmpty(query: NonNullable<ApiRequestOptions['query']>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(query).filter(
      ([, value]) => value !== null && value !== undefined && value !== '',
    ),
  )
}

function readFieldErrors(data: unknown): Record<string, string[]> {
  const first = Array.isArray(data) ? data[0] : null
  if (!isRecord(first)) {
    return {}
  }
  const errors: Record<string, string[]> = {}
  for (const [field, messages] of Object.entries(first)) {
    if (Array.isArray(messages)) {
      errors[field] = messages.map(String)
    }
  }
  return errors
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
