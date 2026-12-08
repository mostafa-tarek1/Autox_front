import type { RouteLocationRaw } from 'vue-router'

import type { StatusTone } from '@/components/ui/StatusChip.vue'

/** A payment in «سجل المدفوعات» (Figma «المدفوعات»). */
export interface PaymentRow {
  id: string
  orderNumber: string
  /** The design's wording (`billing.paymentStatus.*`), or the API's for states it has none for. */
  status: { tone: StatusTone; key?: 'pending' | 'paid' | 'failed'; label?: string }
  /** SAR. */
  amount: number
  /** `shop.payment.methods.*`. */
  methodKey: string
  /** Already formatted. */
  date: string
  /** «استكمال الدفع»: the transfer page for a receipt, or an electronic payment's own page. */
  complete?: RouteLocationRaw
}
