import type { OrderCheckout, OrderItem } from '@/services/api/orders'
import type {
  Payment,
  PaymentMethodCode,
  PaymentOption,
  PaymentOptions,
} from '@/services/api/payments'

/** API shapes for the payment screens, as spec 009 shows them. */

export function orderItem(id: number, unitTotal: number, quantity: number): OrderItem {
  const beforeVat = unitTotal / 1.15
  return {
    id,
    label: 'المورد 1',
    part: { id, number: `P-${id}`, name: `قطعة ${id}` },
    quantity,
    unit_price: {
      before_vat: beforeVat.toFixed(2),
      vat: (unitTotal - beforeVat).toFixed(2),
      total: unitTotal.toFixed(2),
    },
    line_total: (unitTotal * quantity).toFixed(2),
    status: 'available',
    status_label: 'متاح',
    payment_deadline_at: '2026-12-08T09:30:00.000Z',
  }
}

export function checkoutOf(
  items: OrderItem[],
  overrides: Partial<OrderCheckout> = {},
): OrderCheckout {
  return {
    reference: '7KQ2M9XH4P',
    items: items.map((item) => ({ ...item, selected: true })),
    total: items.reduce((sum, item) => sum + Number(item.line_total), 0).toFixed(2),
    shipping: {
      name: 'خالد',
      phone: '+966500000000',
      address_id: 3,
      city: { id: 1, name: 'الرياض' },
      address: 'حي النخيل',
    },
    shipping_note: '',
    can_checkout: true,
    blockers: [],
    ...overrides,
  }
}

const LABELS: Record<PaymentMethodCode, string> = {
  mada: 'مدى',
  card: 'فيزا أو ماستر كارد',
  tabby: 'تابي',
  tamara: 'تمارا',
  wallet: 'المحفظة',
  bank_transfer: 'تحويل بنكي',
}

export function optionOf(
  method: PaymentMethodCode,
  itemsTotal: string,
  overrides: Partial<PaymentOption> = {},
): PaymentOption {
  return {
    method,
    label: LABELS[method],
    available: true,
    reason: null,
    reason_message: null,
    fee: '0.00',
    fee_vat: '0.00',
    total: itemsTotal,
    ...overrides,
  }
}

export function optionsOf(
  items: OrderItem[],
  overrides: Partial<Record<PaymentMethodCode, Partial<PaymentOption>>> = {},
): PaymentOptions {
  const itemsTotal = items.reduce((sum, item) => sum + Number(item.line_total), 0).toFixed(2)
  const methods: PaymentMethodCode[] = [
    'mada',
    'card',
    'tabby',
    'tamara',
    'wallet',
    'bank_transfer',
  ]
  return {
    items,
    items_total: itemsTotal,
    wallet_balance: '0.00',
    methods: methods.map((method) => optionOf(method, itemsTotal, overrides[method])),
  }
}

export function paymentOf(overrides: Partial<Payment> = {}): Payment {
  const item = orderItem(21, 332.35, 1)
  return {
    reference: '6HT3Q8WKDN',
    order_reference: '7KQ2M9XH4P',
    method: 'mada',
    method_label: 'مدى',
    status: 'pending',
    status_label: 'بانتظار الدفع',
    items_total: '332.35',
    fee: '0.00',
    fee_vat: '0.00',
    total: '332.35',
    received: '0.00',
    refunded: '0.00',
    items: [{ ...item, amount: '332.35' }],
    pay_before: '2026-12-08T09:30:00.000Z',
    hold_expires_at: '2099-01-01T00:00:00.000Z',
    paid_at: null,
    redirect_url: 'https://pay.example/fake/6HT3Q8WKDN?provider=gateway',
    ...overrides,
  }
}
