import { configureApi, type ApiConfig } from '@/services/api/client'
import { i18n } from '@/plugins/i18n'

export interface RecordedRequest {
  method: string
  /** Path after `/web/v1/`, with the query string. */
  path: string
  url: URL
  headers: Headers
  /** Parsed JSON body, or the FormData as sent. */
  body: unknown
}

export interface FakeReply {
  status?: number
  message?: string
  data?: unknown
}

type Handler = (request: RecordedRequest) => FakeReply | Promise<FakeReply>

/**
 * Configures the API client against a fake server: `handler` answers each request with the
 * envelope `{ status, message, data }` the Laravel API sends. Returns the requests it received.
 */
export function useFakeApi(handler: Handler, overrides: Partial<ApiConfig> = {}) {
  const requests: RecordedRequest[] = []

  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.toString(), 'http://test.local')
    const headers = new Headers(init?.headers)
    const rawBody = init?.body
    const body = typeof rawBody === 'string' ? (JSON.parse(rawBody) as unknown) : rawBody
    const request: RecordedRequest = {
      method: init?.method ?? 'GET',
      path: decodeURIComponent(url.pathname.replace(/^.*\/web\/v1\//, '') + url.search),
      url,
      headers,
      body,
    }
    requests.push(request)
    const reply = await handler(request)
    const status = reply.status ?? 200
    return new Response(
      JSON.stringify({ status, message: reply.message ?? '', data: reply.data ?? [] }),
      { status, headers: { 'Content-Type': 'application/json' } },
    )
  }

  configureApi({
    baseURL: 'http://test.local/partsx-dashboard',
    getToken: () => 'test-token',
    getLocale: () => i18n.global.locale.value,
    fetch,
    ...overrides,
  })

  return { requests }
}
