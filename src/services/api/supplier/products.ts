import type { ApiEnvelope } from '@/services/api/client'
import { supplierApi, supplierApiBlob, supplierApiEnvelope } from '@/services/api/supplier/client'
import { amount, type Money, type PageMeta } from '@/services/api/types'
import type { PartType } from '@/types/catalog'

/**
 * The supplier's catalogue (spec 005, with 017's price, 020's quantity, 021's discount and 025 §8's
 * orders, lookups and lists): its offers on main-catalogue parts, the catalogue to pick parts from,
 * new parts for the admin to review, alternatives, and the Excel import. Reads work before the
 * current terms are accepted; every write answers `403 {terms_version}` until they are (its message
 * is what the supplier sees). Money is riyals as text with two decimals («1000.00»); a price is sent
 * as typed («1000», «950.5»).
 */

export type SupplierPartStatus = 'active' | 'pending' | 'rejected' | 'disabled'

/** A main-catalogue part as the supplier sees it; `brand` and `origin` are names, not ids. */
export interface SupplierPart {
  id: number
  number: string
  name: string
  /** `null` while an Excel part waits for the admin to classify it. */
  type: PartType | null
  type_label: string | null
  brand: string | null
  origin: string | null
  status: SupplierPartStatus
  status_label: string
}

/** A row of `GET supplier/catalog/parts`: `my_offer_id` is the supplier's offer on it, if any. */
export interface CatalogPart extends SupplierPart {
  my_offer_id: number | null
}

export type DiscountStatus = 'scheduled' | 'running' | 'stopped' | 'ended'

/** Spec 021: the price before VAT while it runs, between two Riyadh days (`Y-m-d`). */
export interface OfferDiscount {
  price: string
  starts_on: string
  ends_on: string
  status: DiscountStatus
  status_label: string
  stopped_by_admin: boolean
  stop_reason: string | null
}

/** An offer of `GET supplier/offers` and of every write on one. */
export interface SupplierOffer {
  id: number
  part: SupplierPart
  /** The supplier's price before VAT. */
  price: string
  commission: string
  net: string
  trader_price: Money
  /** What it can sell now, or `null` (not given): spec 020. */
  quantity: number | null
  /** Held by direct purchases awaiting payment (C-266). */
  reserved_quantity: number
  is_active: boolean
  discount: OfferDiscount | null
  alternatives_count: number
  shown_to_traders: boolean
  updated_at: string | null
}

export interface OfferPage {
  offers: SupplierOffer[]
  meta: PageMeta
}

export interface CatalogPage {
  parts: CatalogPart[]
  meta: PageMeta
}

/**
 * The order of `GET supplier/offers` (025 §8): `newest` by when the offer was added, `highest` and
 * `lowest` by the supplier's price, ties newest first. Without one, the latest updated first.
 */
export type OfferSort = 'newest' | 'highest' | 'lowest'

/** The longest `search` `GET supplier/offers` takes (a longer one is a `422`). */
export const OFFER_SEARCH_MAX = 100

export interface OfferQuery {
  page?: number
  /** In the part number (any spelling) or name. */
  search?: string
  sort?: OfferSort | null
}

/** 25 a page. */
export function fetchOffers({
  page = 1,
  search = '',
  sort = null,
}: OfferQuery = {}): Promise<OfferPage> {
  return supplierApi<OfferPage>('offers', {
    query: { search: search.trim().slice(0, OFFER_SEARCH_MAX), sort, page },
  })
}

/** One offer, as its row in the list (025 §8). Another supplier's or a missing one is a `404`. */
export function fetchOffer(id: number): Promise<SupplierOffer> {
  return supplierApi<SupplierOffer>(`offers/${id}`)
}

/** `newest`: the parts added to the catalogue last (025 §8). Without it, by number. No price. */
export type CatalogSort = 'newest'

export interface CatalogQuery {
  page?: number
  /** Any spelling of part of the number, or the name. */
  search?: string
  sort?: CatalogSort | null
}

/** Active parts and the supplier's own pending ones, 20 a page. */
export function fetchCatalogParts({
  page = 1,
  search = '',
  sort = null,
}: CatalogQuery = {}): Promise<CatalogPage> {
  return supplierApi<CatalogPage>('catalog/parts', {
    query: { search: search.trim(), sort, page },
  })
}

/** The part number as the API compares it: letters and digits only, upper case. */
export function normalizePartNumber(value: string): string {
  return value.replace(/[^\p{L}\p{N}]+/gu, '').toUpperCase()
}

/**
 * The catalogue part with exactly this number in any spelling (`GET supplier/catalog/parts?number=`,
 * 025 §8): the API answers that part alone, or nothing (also for a number it cannot read).
 */
export async function findCatalogPart(number: string): Promise<CatalogPart | null> {
  if (!normalizePartNumber(number)) {
    return null
  }
  const { parts } = await supplierApi<CatalogPage>('catalog/parts', {
    query: { number: number.trim() },
  })
  return parts[0] ?? null
}

/** A type the «قطعة جديدة» form offers, labelled in the request's language. */
export interface PartTypeChoice {
  value: PartType
  label: string
}

export interface CarBrandChoice {
  id: number
  name: string
  logo: string | null
}

export interface OriginCountryChoice {
  id: number
  name: string
}

/** The lists the «قطعة جديدة» form picks from: active brands and countries, in the admin's order. */
export interface CatalogFilters {
  part_types: PartTypeChoice[]
  car_brands: CarBrandChoice[]
  origin_countries: OriginCountryChoice[]
}

/** `GET supplier/catalog/filters` (025 §8): names in the request's language, before the terms too. */
export function fetchCatalogFilters(): Promise<CatalogFilters> {
  return supplierApi<CatalogFilters>('catalog/filters')
}

/** The price as typed, and the quantity: a number sets it, `null` clears it, absent keeps it. */
export interface OfferInput {
  price: string
  quantity?: number | null
}

/** `201`. `409` an offer on the part exists, `422` the part cannot be offered. */
export function createOffer(
  partId: number,
  input: OfferInput,
): Promise<ApiEnvelope<SupplierOffer>> {
  return supplierApiEnvelope<SupplierOffer>('offers', {
    method: 'POST',
    body: { part_id: partId, ...input },
  })
}

/** A catalogue part with the supplier's price and quantity, as a line of a list (025 §13, §14). */
export interface OfferLine extends OfferInput {
  part_id: number
}

/** The most lines `POST supplier/offers/bulk` takes at once. */
export const BULK_OFFERS_MAX = 50

export type OfferRefusalCode = 'already_offered' | 'part_unavailable'

/** A part the bulk add refused: `offer_id` is the supplier's offer on it (`already_offered`). */
export interface RefusedOffer {
  part_id: number
  code: OfferRefusalCode
  reason: string
  offer_id?: number
}

/** `created` as the list shows them, in the order sent. */
export interface BulkOffersResult {
  created: SupplierOffer[]
  rejected: RefusedOffer[]
}

/**
 * Several catalogue parts at once (`POST supplier/offers/bulk`, 025 §13): 1 to 50 different parts.
 * Each is added on its own, so a refused part never stops the others (`200`, the message says how
 * many were added); a line in the wrong format refuses them all (`422` on `offers.N.<field>`).
 */
export function createOffers(offers: OfferLine[]): Promise<ApiEnvelope<BulkOffersResult>> {
  return supplierApiEnvelope<BulkOffersResult>('offers/bulk', {
    method: 'POST',
    body: { offers },
  })
}

export function updateOffer(id: number, input: OfferInput): Promise<ApiEnvelope<SupplierOffer>> {
  return supplierApiEnvelope<SupplierOffer>(`offers/${id}`, { method: 'PUT', body: { ...input } })
}

/** Pauses (hidden from traders, kept with its alternatives) or resumes an offer (C-139). */
export function setOfferActive(id: number, active: boolean): Promise<ApiEnvelope<SupplierOffer>> {
  return supplierApiEnvelope<SupplierOffer>(`offers/${id}/activity`, {
    method: 'PATCH',
    body: { active },
  })
}

export function deleteOffer(id: number): Promise<ApiEnvelope<unknown>> {
  return supplierApiEnvelope<unknown>(`offers/${id}`, { method: 'DELETE' })
}

/**
 * A part the catalogue lacks: the brand and the country are ids from `fetchCatalogFilters` (025 §8),
 * so their names (`brand`, `origin`) are not sent. A missing or inactive one is a `422` on its field.
 */
export interface NewPartInput extends OfferInput {
  number: string
  name: string
  type: PartType | null
  car_brand_id: number | null
  origin_country_id: number | null
  /**
   * One of the supplier's offers: the new part also becomes its alternative, in the same request
   * (025 §14). Another supplier's offer, a missing one or one with 20 alternatives is a `422` on it,
   * and nothing is created.
   */
  alternative_for?: number
}

/**
 * Adds the part (pending the admin's review, hidden from traders until then) with the supplier's
 * offer on it: `201` the offer. A number already in the catalogue creates nothing: `409` with
 * `data.part_id` to offer on instead.
 */
export function createPart(input: NewPartInput): Promise<ApiEnvelope<SupplierOffer>> {
  return supplierApiEnvelope<SupplierOffer>('parts', { method: 'POST', body: { ...input } })
}

export interface DiscountInput {
  price: string
  starts_on: string
  ends_on: string
}

/**
 * Creates, changes or restarts the discount. `422` under `price` (not below the offer's),
 * `starts_on` (before today, unless a running discount keeps its start), `ends_on`.
 */
export function applyDiscount(
  id: number,
  input: DiscountInput,
): Promise<ApiEnvelope<SupplierOffer>> {
  return supplierApiEnvelope<SupplierOffer>(`offers/${id}/discount`, {
    method: 'PUT',
    body: { ...input },
  })
}

/** `404 no_discount`; `422 discount_ended`. */
export function stopDiscount(id: number): Promise<ApiEnvelope<SupplierOffer>> {
  return supplierApiEnvelope<SupplierOffer>(`offers/${id}/discount/stop`, { method: 'POST' })
}

/** `404 no_discount`. */
export function removeDiscount(id: number): Promise<ApiEnvelope<SupplierOffer>> {
  return supplierApiEnvelope<SupplierOffer>(`offers/${id}/discount`, { method: 'DELETE' })
}

/** The supplier's own offer on an alternative: a paused one stays paused (`is_active: false`). */
export interface AlternativeOffer {
  id: number
  price: string
  quantity: number | null
  is_active: boolean
}

/**
 * An alternative of an offer (025 §14): a catalogue part (active, or one of the supplier's own
 * still in review) and the supplier's own offer on it, which carries its price and quantity, or
 * `null`. Traders see it with this offer only (C-101), once it is on sale.
 */
export interface OfferAlternative extends SupplierPart {
  my_offer: AlternativeOffer | null
}

/** The most alternatives one offer lists (spec 005 US-5). */
export const ALTERNATIVES_MAX = 20

interface AlternativesReply {
  alternatives: OfferAlternative[]
}

export async function fetchAlternatives(offerId: number): Promise<OfferAlternative[]> {
  const { alternatives } = await supplierApi<AlternativesReply>(`offers/${offerId}/alternatives`)
  return alternatives
}

/**
 * Adds parts to the offer's alternatives with the supplier's price and quantity for each
 * (`POST supplier/offers/{id}/alternatives`, 025 §14): its offer on each part is created, or its
 * price and quantity changed (a quantity left out stays, `null` clears it). All or nothing: a part
 * that cannot be an alternative (the offer's own, another supplier's in review) is a `422` with
 * `data.part_ids`; going past 20 alternatives is a `422` on `alternatives`. Answers the whole list.
 */
export function addAlternatives(
  offerId: number,
  alternatives: OfferLine[],
): Promise<ApiEnvelope<AlternativesReply>> {
  return supplierApiEnvelope<AlternativesReply>(`offers/${offerId}/alternatives`, {
    method: 'POST',
    body: { alternatives },
  })
}

/** Takes one part off the alternatives; the supplier's offer on it stays. Answers the rest. */
export function removeAlternative(
  offerId: number,
  partId: number,
): Promise<ApiEnvelope<AlternativesReply>> {
  return supplierApiEnvelope<AlternativesReply>(`offers/${offerId}/alternatives/${partId}`, {
    method: 'DELETE',
  })
}

/** The API's own template (`number, name, type, brand, origin, price, quantity`), read with the token. */
export function fetchOffersTemplate(): Promise<Blob> {
  return supplierApiBlob('offers/template')
}

/**
 * Where an uploaded file stands (025 §12, C-261). It is read first (`queued` → `processing`) and
 * waits in `review`: the supplier removes the rows it does not want, then confirms (back to
 * `queued` → `processing` with `confirmed_at`, then `completed`) or discards it (`discarded`). A
 * file that cannot be read at all (unreadable, old template, too many rows, no rows) is `failed`.
 */
export type ImportStatus = 'queued' | 'processing' | 'review' | 'completed' | 'failed' | 'discarded'

/**
 * Exact counts. In `review`: `rows` read, `valid` + `invalid` still kept (`rows` - `removed`),
 * `new_parts` the different new numbers among them, `warnings` the kept rows warned about. Once
 * applied: the kept `rows`, `created`, `updated`, `rejected` (refused rows left in, and rows the
 * apply refused) and `new_parts`. `failure` says why a `failed` file was not read at all.
 */
export interface ImportSummary {
  rows?: number
  valid?: number
  invalid?: number
  removed?: number
  created?: number
  updated?: number
  new_parts?: number
  rejected?: number
  warnings?: number
  failure?: string
}

/** `row` is the line in the sheet (the heading is line 1). */
export interface ImportRowError {
  row: number
  number: string
  reason: string
}

export interface ImportRowWarning {
  row: number
  number: string
  warning: string
}

export interface CatalogImport {
  id: number
  kind: string
  original_name: string
  status: ImportStatus
  status_label: string
  summary: ImportSummary | null
  /** The apply's result, up to 500 each, with a single import only. */
  row_errors?: ImportRowError[]
  row_warnings?: ImportRowWarning[]
  /** `null` until the supplier confirms the review. */
  confirmed_at: string | null
  /** When an unconfirmed review is discarded by itself; `null` outside `review`. */
  expires_at: string | null
  started_at: string | null
  finished_at: string | null
  created_at: string | null
}

/**
 * What confirming would do with a valid row: add the number to the catalogue for the admin to
 * review (`new_part`), add an offer on a catalogue part (`create`) or change the supplier's offer
 * on it (`update`).
 */
export type ImportRowAction = 'new_part' | 'create' | 'update'

/** A row of the file under review, its cells as the file has them. */
export interface ImportReviewRow {
  /** The line in the sheet: what removing it sends. */
  row: number
  number: string
  name: string
  /** As written in the file; `type_label` only when the catalogue knows the type. */
  type: string | null
  type_label: string | null
  brand: string | null
  origin: string | null
  /** Riyals before VAT, `null` when unreadable (also on a refused row). */
  price: string | null
  quantity: number | null
  /**
   * The file has a quantity column: then a blank cell (`quantity: null`) clears the quantity of the
   * offer an `update` row changes; without it the quantity stays as it is (C-264).
   */
  quantity_given: boolean
  status: 'valid' | 'invalid'
  /** Why the row is refused. */
  error: string | null
  /** The file differs from the catalogue (the catalogue wins), or the number repeats (C-99). */
  warnings: string[]
  /** `null` on a refused row. */
  action: ImportRowAction | null
}

export interface ImportRowsPage {
  rows: ImportReviewRow[]
  meta: PageMeta
}

export type ImportRowFilter = 'invalid' | 'valid'

export interface ImportRowsQuery {
  page?: number
  /** Only the refused rows, or only the valid ones. */
  filter?: ImportRowFilter | null
}

/**
 * Why a review step was refused (`data.code`), besides `403 {terms_version}`: `not_in_review`
 * (`409`: confirmed, discarded, still being read, or past `expires_at`), `nothing_to_apply` (`422`:
 * no valid row is left to confirm), `row_not_found` (`404`: no such line, or removed already).
 */
export type ImportReviewRefusal = 'not_in_review' | 'nothing_to_apply' | 'row_not_found'

/**
 * Uploads an `.xlsx`, `.xls` or `.csv` file (up to 10 MB): `202`, `queued`. Nothing is applied:
 * the file is read, then waits in `review` (or ends `failed`).
 */
export function uploadOffersFile(file: File): Promise<ApiEnvelope<CatalogImport>> {
  const body = new FormData()
  body.append('file', file)
  return supplierApiEnvelope<CatalogImport>('offers/imports', { method: 'POST', body })
}

/** The file with its status, counters and, once applied, the rows refused and warned about. */
export function fetchImport(id: number): Promise<CatalogImport> {
  return supplierApi<CatalogImport>(`offers/imports/${id}`)
}

/**
 * The rows kept in a file under review, 50 a page: the refused ones first, then by line.
 * `409 not_in_review` outside `review` or past `expires_at`.
 */
export function fetchImportRows(
  id: number,
  { page = 1, filter = null }: ImportRowsQuery = {},
): Promise<ImportRowsPage> {
  return supplierApi<ImportRowsPage>(`offers/imports/${id}/rows`, { query: { filter, page } })
}

/** Leaves a line out of the review: the file with its new counters. */
export function removeImportRow(id: number, row: number): Promise<ApiEnvelope<CatalogImport>> {
  return supplierApiEnvelope<CatalogImport>(`offers/imports/${id}/rows/${row}`, {
    method: 'DELETE',
  })
}

/**
 * Applies the valid rows kept: `202`, `queued` with `confirmed_at`, then `processing` → `completed`
 * or `failed`. Every row is checked again while applying, so its `row_errors` are the result.
 */
export function confirmImport(id: number): Promise<ApiEnvelope<CatalogImport>> {
  return supplierApiEnvelope<CatalogImport>(`offers/imports/${id}/confirm`, { method: 'POST' })
}

/** Drops the review (`discarded`): nothing in the file is applied. Works past `expires_at` too. */
export function discardImport(id: number): Promise<ApiEnvelope<CatalogImport>> {
  return supplierApiEnvelope<CatalogImport>(`offers/imports/${id}`, { method: 'DELETE' })
}

/** Being read or applied: worth asking again in a moment. */
export function isImportBusy(job: CatalogImport): boolean {
  return job.status === 'queued' || job.status === 'processing'
}

/** The offers an applied file added or changed: what «قمت بإضافة» counts (not its `rows`). */
export function importedCount(job: CatalogImport): number {
  return (job.summary?.created ?? 0) + (job.summary?.updated ?? 0)
}

/** A discount as the drawer shows it. */
export interface ProductDiscount {
  price: number
  /** `Y-m-d`, Riyadh. */
  startsOn: string
  endsOn: string
  status: DiscountStatus
  statusLabel: string
  stoppedByAdmin: boolean
  stopReason: string | null
}

/** A row of «قطع الغيار» (Figma 754:15902) and what the drawers and the edit page read. */
export interface SupplierProduct {
  /** The offer's id. */
  id: number
  partId: number
  partNumber: string
  name: string
  type: PartType | null
  typeLabel: string | null
  brand: string | null
  origin: string | null
  /** The part's own status: `pending` while a new part waits for the admin (traders see nothing). */
  partStatus: SupplierPartStatus
  price: number
  /** As the API sends it, for the edit form. */
  priceText: string
  quantity: number | null
  reservedQuantity: number
  /** The «متوفر / غير متوفر» switch: the API's `is_active`. */
  available: boolean
  discount: ProductDiscount | null
}

export function toSupplierProduct(offer: SupplierOffer): SupplierProduct {
  const { discount } = offer
  return {
    id: offer.id,
    partId: offer.part.id,
    partNumber: offer.part.number,
    name: offer.part.name,
    type: offer.part.type,
    typeLabel: offer.part.type_label,
    brand: offer.part.brand,
    origin: offer.part.origin,
    partStatus: offer.part.status,
    price: amount(offer.price),
    priceText: offer.price,
    quantity: offer.quantity,
    reservedQuantity: offer.reserved_quantity ?? 0,
    available: offer.is_active,
    discount: discount
      ? {
          price: amount(discount.price),
          startsOn: discount.starts_on,
          endsOn: discount.ends_on,
          status: discount.status,
          statusLabel: discount.status_label,
          stoppedByAdmin: discount.stopped_by_admin,
          stopReason: discount.stop_reason,
        }
      : null,
  }
}

/** A riyal amount the API takes: digits, up to two decimals, above zero; `''` otherwise. */
export function priceInput(value: string): string {
  const trimmed = value.trim()
  return /^\d+(\.\d{1,2})?$/.test(trimmed) && Number(trimmed) > 0 ? trimmed : ''
}

/** A `Y-m-d` day as the design writes it: «15/10/2027». */
export function formatDay(day: string): string {
  const [year, month, date] = day.split('-')
  return year && month && date ? `${date}/${month}/${year}` : day
}
