import type {
  SupplierQuote,
  SupplierQuoteItem,
  SupplierQuoteStatus,
} from '@/components/dashboard/quotes/types'
import { supplierApi } from '@/services/api/supplier/client'
import { amount, type PageMeta } from '@/services/api/types'
import type { PartType } from '@/types/catalog'

/**
 * The quotation requests a supplier was invited to price, from the supplier's account (spec 014
 * §2, ../Autox/specs/014-rfq/api.md, and spec 025 §9): open even when newer terms are not accepted
 * yet (C-113). Nothing about the trader or the other suppliers. The offer's amounts are halalas
 * (integers); `offered_total` is riyals as a string (`"1200.00"`).
 */

/** `declined`: the supplier said the quantity is not available (025 §16, «اعتذرت»). */
export type SupplierRfqStatus = 'awaiting_reply' | 'replied' | 'won' | 'closed' | 'declined'

/**
 * The list's order (spec 025 §9): `newest` / `oldest` by when the supplier was invited, `highest` /
 * `lowest` by `offered_total` (the requests without one last). Without it, newest first.
 */
export type SupplierRfqSort = 'newest' | 'oldest' | 'highest' | 'lowest'

export interface SupplierRfqListEntry {
  reference: string
  status: SupplierRfqStatus
  status_label: string
  /** The supplier withdrew the offer (status stays `replied` while replies are open). */
  withdrawn: boolean
  items_count: number
  response_deadline_at: string
  valid_until: string
  /** The offer's latest version; `null` before the first one. */
  quoted_at: string | null
  /** Not closed for this supplier, not won, open before the reply deadline, account active. */
  can_quote: boolean
  /** A standing offer on an open or closed-for-replies request, before `valid_until`. */
  can_withdraw: boolean
  /** When the supplier was invited (ISO). */
  created_at: string
  /**
   * The offer before VAT (each piece's price × its quantity), SAR: standing, accepted, or standing
   * when the request closed. `null` before the first offer and after a withdrawal (back once the
   * offer is sent again).
   */
  offered_total: string | null
}

/**
 * A requested part, with the catalog's attributes in the shape of spec 023 §1 (spec 025 §9): each
 * one `null` for a part that is not in the catalog.
 */
export interface SupplierRfqItem {
  rfq_item_id: number
  part_number: string
  part_name: string
  quantity: number
  type: PartType | null
  /** The type's name in the request's language («أصلي»). */
  type_label: string | null
  brand: string | null
  brand_logo: string | null
  origin: string | null
}

/** The quote tiles (spec 025 §9). */
export interface SupplierRfqStats {
  /** Offers sent that stand or were decided (withdrawn ones left out). */
  sent: number
  /** Offers the trader accepted (`won`). */
  accepted: number
  /** Offers standing when the request closed without accepting them. */
  rejected: number
}

export interface SupplierRfqOfferLine {
  rfq_item_id: number
  quantity: number
  unit_price_halalas: number
  unit_vat_halalas: number
  unit_total_halalas: number
  unit_commission_halalas: number
  unit_net_halalas: number
}

/** The supplier's own offer, priced and fixed by the platform when sent (FR-002). */
export interface SupplierRfqOffer {
  version: number
  quoted_at: string
  lines: SupplierRfqOfferLine[]
  subtotal_halalas: number
  vat_halalas: number
  total_halalas: number
  commission_halalas: number
  net_halalas: number
  commission_bps: number
}

export interface SupplierRfq extends SupplierRfqListEntry {
  items: SupplierRfqItem[]
  /** `null` before the first offer; kept after a withdrawal or the request closing, as a record. */
  offer: SupplierRfqOffer | null
}

/** One price per requested part: the price of ONE piece before VAT, 1 to 100,000,000 halalas. */
export interface SupplierOfferLine {
  rfq_item_id: number
  unit_price_halalas: number
}

/**
 * 20 per page, newest first unless `sort` says otherwise; `status` narrows to one of the
 * supplier's four states.
 */
export function fetchSupplierRfqs(
  page = 1,
  {
    status = null,
    sort = null,
  }: { status?: SupplierRfqStatus | null; sort?: SupplierRfqSort | null } = {},
): Promise<{ rfqs: SupplierRfqListEntry[]; meta: PageMeta }> {
  return supplierApi<{ rfqs: SupplierRfqListEntry[]; meta: PageMeta }>('rfqs', {
    query: { status, sort, page },
  })
}

/** `GET supplier/rfqs/stats`: the three tiles above the list. */
export function fetchSupplierRfqStats(): Promise<SupplierRfqStats> {
  return supplierApi<SupplierRfqStats>('rfqs/stats')
}

/** `404` when the supplier was not invited to it. */
export function fetchSupplierRfq(reference: string): Promise<SupplierRfq> {
  return supplierApi<SupplierRfq>(`rfqs/${encodeURIComponent(reference)}`)
}

/**
 * Sends (or replaces, bumping `version`) the offer: one line per requested part, never partial
 * (C-213). The trader sees it at once. `422` `rfq_closed`, `rfq_quoting_closed`,
 * `supplier_suspended`, `rfq_lines_mismatch`, `rfq_offer_too_large`, or validation on
 * `lines.N.*`.
 */
export function sendSupplierOffer(
  reference: string,
  lines: SupplierOfferLine[],
): Promise<SupplierRfq> {
  return supplierApi<SupplierRfq>(`rfqs/${encodeURIComponent(reference)}/offer`, {
    method: 'POST',
    body: { lines },
  })
}

/**
 * Withdraws the standing offer. While replies are open it can be sent again; after the reply
 * deadline the invitation closes with it. `422 offer_not_withdrawable` otherwise.
 */
export function withdrawSupplierOffer(reference: string): Promise<SupplierRfq> {
  return supplierApi<SupplierRfq>(`rfqs/${encodeURIComponent(reference)}/withdraw`, {
    method: 'POST',
  })
}

/**
 * «الكمية غير متوفره لدي حاليا» (025 §16): the invitation ends as `declined` and a standing offer is
 * withdrawn with it; the trader is told (without the supplier's name). Only while an offer can be
 * sent (`can_quote`). `409 not_declinable` (declined already, won, or closed), `422`
 * `rfq_quoting_closed` (too late, as a late offer) or `supplier_suspended`.
 */
export function declineSupplierRfq(reference: string): Promise<SupplierRfq> {
  return supplierApi<SupplierRfq>(`rfqs/${encodeURIComponent(reference)}/decline`, {
    method: 'POST',
  })
}

/** The design's chip for the API's state (see {@link SupplierQuoteStatus}). */
export function supplierQuoteStatus(
  entry: Pick<SupplierRfqListEntry, 'status' | 'withdrawn'>,
): SupplierQuoteStatus {
  switch (entry.status) {
    case 'awaiting_reply':
      return 'awaitingOffer'
    case 'replied':
      return entry.withdrawn ? 'awaitingOffer' : 'offerSent'
    case 'won':
      return 'accepted'
    case 'declined':
      return 'declined'
    default:
      return 'closed'
  }
}

function toItem(item: SupplierRfqItem, unitHalalas: number | undefined): SupplierQuoteItem {
  return {
    id: item.rfq_item_id,
    name: item.part_name,
    partNumber: item.part_number,
    type: item.type,
    typeLabel: item.type_label,
    origin: item.origin,
    quantity: item.quantity,
    unitPrice: unitHalalas === undefined ? null : unitHalalas / 100,
  }
}

/** The offer's figures while it counts: standing, or accepted (`offered_total` is set). */
function offerOf(entry: SupplierRfqListEntry | SupplierRfq): SupplierRfqOffer | null {
  return 'offer' in entry && entry.offer && entry.offered_total !== null ? entry.offer : null
}

/** A list entry, or a request read on its own (which adds its parts). */
export function toSupplierQuote(entry: SupplierRfqListEntry | SupplierRfq): SupplierQuote {
  const offer = offerOf(entry)
  return {
    reference: entry.reference,
    status: supplierQuoteStatus(entry),
    createdAt: entry.created_at,
    offeredPrice: entry.offered_total === null ? null : amount(entry.offered_total),
    hasOffer: entry.status === 'replied' && !entry.withdrawn,
    canQuote: entry.can_quote,
    canWithdraw: entry.can_withdraw,
    items:
      'items' in entry
        ? entry.items.map((item) =>
            toItem(
              item,
              offer?.lines.find((line) => line.rfq_item_id === item.rfq_item_id)
                ?.unit_price_halalas,
            ),
          )
        : null,
    offer: offer
      ? {
          total: offer.subtotal_halalas / 100,
          net: offer.net_halalas / 100,
          commissionPercent: offer.commission_bps / 100,
        }
      : null,
  }
}

/** «1296.51» → 129651; `null` unless a positive amount with up to two decimals. */
export function riyalsToHalalas(value: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim())
  if (!match) {
    return null
  }
  const halalas = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return halalas > 0 ? halalas : null
}

/** 129651 → «1296.51», 150000 → «1500»: an amount as typed in the price field. */
export function halalasToRiyals(halalas: number): string {
  return (halalas / 100).toFixed(2).replace(/\.00$/, '')
}
