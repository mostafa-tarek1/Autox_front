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

/** The offer's alternatives: catalogue parts, shown to traders with this offer only (C-101). */
export async function fetchAlternatives(offerId: number): Promise<SupplierPart[]> {
  const { alternatives } = await supplierApi<{ alternatives: SupplierPart[] }>(
    `offers/${offerId}/alternatives`,
  )
  return alternatives
}

/**
 * Replaces the whole list: up to 20 different active parts, never the offer's own. `422` with
 * `data.part_ids` (the refused ones) changes nothing.
 */
export async function saveAlternatives(
  offerId: number,
  partIds: number[],
): Promise<SupplierPart[]> {
  const { alternatives } = await supplierApi<{ alternatives: SupplierPart[] }>(
    `offers/${offerId}/alternatives`,
    { method: 'PUT', body: { part_ids: partIds } },
  )
  return alternatives
}

/** The API's own template (`number, name, type, brand, origin, price, quantity`), read with the token. */
export function fetchOffersTemplate(): Promise<Blob> {
  return supplierApiBlob('offers/template')
}

export type ImportStatus = 'queued' | 'processing' | 'completed' | 'failed'

/** Exact counts; `failure` says why a `failed` file was not read at all. */
export interface ImportSummary {
  rows?: number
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
  /** Up to 500 each, with a single import only. */
  row_errors?: ImportRowError[]
  row_warnings?: ImportRowWarning[]
  started_at: string | null
  finished_at: string | null
  created_at: string | null
}

/**
 * Uploads an `.xlsx` or `.csv` file (up to 10 MB): `202`, `queued`. There is no preview: the file
 * is imported in the background as it is, matched on the part number; a file with a `quantity`
 * column clears the quantity of a blank cell (C-264).
 */
export function uploadOffersFile(file: File): Promise<ApiEnvelope<CatalogImport>> {
  const body = new FormData()
  body.append('file', file)
  return supplierApiEnvelope<CatalogImport>('offers/imports', { method: 'POST', body })
}

/** `queued` → `processing` → `completed` or `failed`, with the rows refused and warned about. */
export function fetchImport(id: number): Promise<CatalogImport> {
  return supplierApi<CatalogImport>(`offers/imports/${id}`)
}

export function isImportDone(job: CatalogImport): boolean {
  return job.status === 'completed' || job.status === 'failed'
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
