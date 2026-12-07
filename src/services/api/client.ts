import { FetchError, ofetch, type $Fetch, type FetchOptions } from 'ofetch'

/**
 * One client for the Laravel API (`/web/v1`, see ../Autox/specs/003-trader-onboarding/api.md):
 * every reply is `{ status, message, data }`, errors included. The client sends the Bearer token
 * and the UI language, unwraps `data` and turns any failure into an {@link ApiError}.
 *
 * It holds no Nuxt state: src/nuxt/plugins/api.ts configures it once, tests configure it with a
 * fake `fetch`. Calls belong in the browser only (event handlers, `onMounted`): the token lives in
 * localStorage, and the pages are pre-rendered without it.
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
  getToken: () => string | null
  getLocale: () => string
  /** A signed-in call came back 401: the token expired (60 min) or was revoked. */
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

export function configureApi(next: ApiConfig): void {
  config = next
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
  if (!config || !client) {
    throw new Error('The API client is not configured (src/nuxt/plugins/api.ts).')
  }
  const token = config.getToken()
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': config.getLocale(),
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  const request: FetchOptions<'json'> = {
    method: options.method ?? 'GET',
    headers,
    query: options.query ? withoutEmpty(options.query) : undefined,
    body: options.body,
    signal: options.signal,
  }
  try {
    return await client<ApiEnvelope<T>>(path.replace(/^\/+/, ''), request)
  } catch (error) {
    throw toApiError(error, Boolean(token))
  }
}

/**
 * A file the API streams only to its owner (invoice documents, return photos): fetched with the
 * token, never put in `<img src>` or a link directly. `url` is the full URL the API gives
 * (`{APP_URL}/web/v1/…`) or a path under `/web/v1`.
 */
export async function apiBlob(url: string, signal?: AbortSignal): Promise<Blob> {
  if (!config || !client) {
    throw new Error('The API client is not configured (src/nuxt/plugins/api.ts).')
  }
  const token = config.getToken()
  const headers: Record<string, string> = { 'Accept-Language': config.getLocale() }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }
  try {
    return await client(apiPath(url), { headers, responseType: 'blob', signal })
  } catch (error) {
    throw toApiError(error, Boolean(token))
  }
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

function toApiError(error: unknown, signedIn: boolean): ApiError {
  if (!(error instanceof FetchError) || !error.response) {
    const message = error instanceof Error ? error.message : String(error)
    return new ApiError(0, message)
  }
  const status = error.response.status
  const body: unknown = error.data
  const message =
    isRecord(body) && typeof body.message === 'string' ? body.message : error.response.statusText
  const data = isRecord(body) ? body.data : null
  const apiError = new ApiError(status, message, data)

  if (signedIn && status === 401) {
    config?.onUnauthorized?.()
  }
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
