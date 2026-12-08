import type { PaymentSummary } from '@/components/shop/types'
import { api, apiEnvelope, type ApiEnvelope } from '@/services/api/client'
import type { OrderItem } from '@/services/api/orders'
import { amount } from '@/services/api/types'

/**
 * Payments (spec 009, ../Autox/specs/009-checkout-and-payments/api.md). Card data is never typed
 * in this app (PCI DSS): electronic methods redirect to the provider's page, which returns the
 * trader to `/payments/{reference}`. Amounts are computed by the server only.
 */

export type PaymentMethodCode = 'mada' | 'card' | 'tabby' | 'tamara' | 'wallet' | 'bank_transfer'

export const ELECTRONIC_METHODS: readonly PaymentMethodCode[] = ['mada', 'card', 'tabby', 'tamara']

/** The design's name for each method (`shop.payment.methods.*`), shown instead of the API's `label`. */
export const METHOD_COPY: Readonly<Record<PaymentMethodCode, string>> = {
  wallet: 'shop.payment.methods.wallet',
  card: 'shop.payment.methods.card',
  mada: 'shop.payment.methods.mada',
  tabby: 'shop.payment.methods.tabby',
  tamara: 'shop.payment.methods.tamara',
  bank_transfer: 'shop.payment.methods.bankTransfer',
}

export type UnavailableReason =
  'over_limit' | 'insufficient_balance' | 'not_configured' | 'rfq_transfer_only'

export interface PaymentOption {
  method: PaymentMethodCode
  label: string
  available: boolean
  reason: UnavailableReason | null
  /** Ready to show, in the request's language. */
  reason_message: string | null
  /** The fee's rate, «2.5» (spec 023 §4); absent on older servers. */
  fee_percent?: string
  fee: string
  fee_vat: string
  total: string
}

export interface PaymentOptions {
  items: OrderItem[]
  items_total: string
  wallet_balance: string
  /** Always mada, card, tabby, tamara, wallet, bank_transfer. */
  methods: PaymentOption[]
}

export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'awaiting_receipt'
  | 'under_review'
  | 'short'
  | 'cancelled'

export interface TransferReceipt {
  id: number
  status: 'pending' | 'accepted' | 'rejected'
  status_label: string
  rejection_reason: string | null
  uploaded_at: string
}

/** `bank_code`: AutoX's bank from the IBAN («80» for Al Rajhi), for its logo (spec 023 §4). */
export interface TransferBank {
  bank_name: string
  bank_code?: string | null
  account_name: string
  iban: string
}

export interface Payment {
  reference: string
  order_reference: string
  method: PaymentMethodCode
  method_label: string
  status: PaymentStatus
  status_label: string
  items_total: string
  fee: string
  fee_vat: string
  total: string
  received: string
  refunded: string
  items: Array<OrderItem & { amount: string }>
  pay_before: string | null
  hold_expires_at: string | null
  paid_at: string | null
  /** Electronic and `pending` only. */
  redirect_url?: string
  /** The rate the fee was worked out at, `"0"` for transfers and the wallet (spec 023 §4). */
  fee_percent?: string
  /** Bank transfer only, always in AutoX's name. */
  bank?: TransferBank
  receipts?: TransferReceipt[]
  shortfall_deadline_at?: string | null
  /** Bank transfer in `short` only (`total - received`). */
  remaining?: string
}

/** `422 items_not_payable` (+ `item_ids`) when an item cannot be paid any more. */
export function fetchPaymentOptions(
  orderReference: string,
  itemIds: number[],
): Promise<PaymentOptions> {
  return api<PaymentOptions>(`orders/${encodeURIComponent(orderReference)}/payment-options`, {
    query: { 'items[]': itemIds },
  })
}

/**
 * Opens one payment for the items, with one method. `201`: wallet → `paid`; electronic →
 * `pending` + `redirect_url`; bank transfer → `awaiting_receipt` + `bank`. Errors: `422`
 * `address_incomplete`, `items_not_payable`, `over_limit`, `insufficient_balance`,
 * `not_configured`, `rfq_transfer_only`; `502 provider_unavailable` (the items are free again).
 */
export function openPayment(
  orderReference: string,
  body: { items: number[]; method: PaymentMethodCode; address_id?: number | null },
): Promise<Payment> {
  const payload: Record<string, unknown> = { items: body.items, method: body.method }
  if (body.address_id) {
    payload.address_id = body.address_id
  }
  return api<Payment>(`orders/${encodeURIComponent(orderReference)}/payments`, {
    method: 'POST',
    body: payload,
  })
}

/** While `pending`, this call itself asks the provider for the result. */
export function fetchPayment(reference: string, signal?: AbortSignal): Promise<Payment> {
  return api<Payment>(`payments/${encodeURIComponent(reference)}`, { signal })
}

/**
 * Uploads a transfer receipt (jpg, jpeg, png or pdf; 5 MB by default). `201` → `under_review`.
 * `409 not_accepting_receipts`, `422 deadline_passed`, `422` validation on `file`.
 */
export function uploadReceipt(reference: string, file: File): Promise<ApiEnvelope<Payment>> {
  const form = new FormData()
  form.append('file', file)
  return apiEnvelope<Payment>(`payments/${encodeURIComponent(reference)}/receipts`, {
    method: 'POST',
    body: form,
  })
}

/** Where the receipt form applies: a transfer waiting for its (first, or remaining) receipt. */
export function acceptsReceipt(payment: Pick<Payment, 'method' | 'status'>): boolean {
  return (
    payment.method === 'bank_transfer' &&
    (payment.status === 'awaiting_receipt' || payment.status === 'short')
  )
}

/**
 * The order summary box for the items being paid: the count, the price before VAT (plus the
 * payment fee, if any), and the VAT as what is left of the server's total, so the rows always add
 * up to the amount charged.
 */
export function summarize(
  items: Array<Pick<OrderItem, 'quantity' | 'unit_price'>>,
  total: string,
  fee: string = '0',
): PaymentSummary {
  const count = items.reduce((sum, item) => sum + item.quantity, 0)
  const beforeVat = items.reduce(
    (sum, item) => sum + amount(item.unit_price.before_vat) * item.quantity,
    0,
  )
  const subtotal = roundMoney(beforeVat + amount(fee))
  const charged = amount(total)
  return { count, subtotal, vat: roundMoney(charged - subtotal), total: charged }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}
