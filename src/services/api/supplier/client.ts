import {
  api,
  apiBlob,
  apiEnvelope,
  type ApiEnvelope,
  type ApiRequestOptions,
} from '@/services/api/client'

/**
 * Calls under `web/v1/supplier/` with the supplier's session (spec 004 §أساسيات): its token never
 * opens a trader route, nor a trader's a supplier one. `path` is relative to `supplier/`
 * (`me`, `offers?page=2`…).
 */
type SupplierOptions = Omit<ApiRequestOptions, 'session'>

export function supplierPath(path: string): string {
  return `supplier/${path.replace(/^\/+/, '')}`
}

/** The reply's `data`. */
export function supplierApi<T>(path: string, options: SupplierOptions = {}): Promise<T> {
  return api<T>(supplierPath(path), { ...options, session: 'supplier' })
}

/** The whole reply, for the calls whose `message` is shown. */
export function supplierApiEnvelope<T>(
  path: string,
  options: SupplierOptions = {},
): Promise<ApiEnvelope<T>> {
  return apiEnvelope<T>(supplierPath(path), { ...options, session: 'supplier' })
}

/**
 * A file the API streams to the supplier only (invoice documents, the offers template, exports),
 * read with the token. `url` is a full URL the API gave (`{APP_URL}/web/v1/supplier/…`) or a path
 * relative to `supplier/`.
 */
export function supplierApiBlob(url: string, signal?: AbortSignal): Promise<Blob> {
  return apiBlob(url.includes('/web/v1/') ? url : supplierPath(url), signal, 'supplier')
}
