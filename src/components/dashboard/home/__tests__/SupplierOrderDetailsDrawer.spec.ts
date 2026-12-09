import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import SupplierOrderDetailsDrawer from '@/components/dashboard/home/SupplierOrderDetailsDrawer.vue'
import {
  requestDetails,
  shipmentDetails,
  type SupplierOrderDetails,
} from '@/components/dashboard/home/supplierOrders'
import { i18n } from '@/plugins/i18n'
import type { AvailabilityRequest } from '@/services/api/supplier/availability'
import type { Shipment } from '@/services/api/supplier/shipments'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
})

const lamp = {
  id: 12,
  number: '81110-06A40',
  name: 'فانوس كامري',
  type: 'original' as const,
  type_label: 'أصلي',
  brand: 'تويوتا',
  brand_logo: 'https://cdn.test/brands/toyota.png',
  origin: 'اليابان',
}

function request(): AvailabilityRequest {
  return {
    id: 9,
    number: '7KQ2M9XH4P',
    status: 'replied',
    status_label: 'ردّ المورد',
    response_deadline_at: '2026-12-09T11:00:00.000000Z',
    replied_at: '2026-12-09T10:00:00.000000Z',
    payment_deadline_at: '2026-12-10T10:00:00.000000Z',
    can_reply: false,
    items_count: 1,
    created_at: '2026-12-07T08:00:00.000000Z',
    total: '450.00',
    items: [
      {
        id: 21,
        part: lamp,
        quantity: 2,
        unit_price: '225.00',
        line_total: '450.00',
        status: 'available',
        status_label: 'متوفرة',
      },
    ],
  }
}

function shipment(): Shipment {
  return {
    id: 1,
    number: '3EHMP66ZQ7',
    paid_at: '2026-12-08T06:30:00.000000Z',
    receipt_due_at: '2026-12-11T06:30:00.000000Z',
    items_count: 2,
    has_in_transit_items: true,
    total: '2040.00',
    stage: { value: 'in_transit', label: 'في الطريق' },
    shipping: {
      organization_name: 'مؤسسة تجريبية',
      trader_name: 'تاجر تجريبي',
      phone: '+966500000000',
      city: 'الرياض',
      address: 'حي تجريبي، شارع 1',
    },
    items: [
      {
        id: 1,
        part: lamp,
        quantity: 2,
        unit_price: '1000.00',
        line_total: '2000.00',
        unit_net: '950.00',
        line_net: '1900.00',
        stage: { value: 'cancelled', label: 'ملغى' },
        cancel_cause: { value: 'out_of_stock', label: 'نفاد' },
        can_report_out_of_stock: false,
      },
      {
        id: 2,
        part: {
          id: 13,
          number: '04152-YZZA1',
          name: 'فلتر زيت',
          type: null,
          type_label: null,
          brand: null,
          brand_logo: null,
          origin: null,
        },
        quantity: 1,
        unit_price: '40.00',
        line_total: '40.00',
        unit_net: '38.00',
        line_net: '38.00',
        stage: { value: 'in_transit', label: 'في الطريق' },
        cancel_cause: null,
        can_report_out_of_stock: true,
      },
    ],
  }
}

async function openWith(details: SupplierOrderDetails) {
  const wrapper = mount(SupplierOrderDetailsDrawer, {
    props: { open: true, order: details, details },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await nextTick()
  return document.body.textContent ?? ''
}

/** The drawer's item rows, as text. */
function itemRows(): string[] {
  return [...document.body.querySelectorAll('[aria-labelledby="order-items-title"] li')].map(
    (row) => row.textContent ?? '',
  )
}

describe('SupplierOrderDetailsDrawer', () => {
  it('hides the trader before payment: a request has no shipping details', async () => {
    const text = await openWith(requestDetails(request(), new Date('2026-12-09T12:00:00Z')))

    expect(text).toContain('#7KQ2M9XH4P')
    expect(text).toContain('07/12/2026')
    expect(text).toContain('بانتظار الدفع')
    expect(text).toContain('فانوس كامري')
    expect(text).toContain('سيتم اظهار البيانات بعد اتمام الدفع')
  })

  it("shows each part's type, origin and brand, its line and the order's total", async () => {
    await openWith(requestDetails(request(), new Date('2026-12-09T12:00:00Z')))

    const [row] = itemRows()
    expect(row).toContain('أصلي')
    expect(row).toContain('اليابان')
    expect(row).toContain('تويوتا')
    expect(row).toContain('2 قطع')
    expect(row).toContain('450.00')
    const logo = document.body.querySelector<HTMLImageElement>('li img')
    expect(logo?.getAttribute('src')).toBe('https://cdn.test/brands/toyota.png')
    const total = [...document.body.querySelectorAll('p')].find((line) =>
      line.textContent?.includes('الاجمالي:'),
    )
    expect(total?.textContent).toContain('450')
    expect(total?.textContent).not.toContain('—')
  })

  it("shows the trader's shipping details once paid, and which items not to ship", async () => {
    const text = await openWith(shipmentDetails(shipment()))

    expect(text).toContain('تاجر تجريبي')
    expect(text).toContain('+966500000000')
    expect(text).toContain('حي تجريبي، شارع 1، الرياض')
    expect(text).not.toContain('سيتم اظهار البيانات بعد اتمام الدفع')
    // The shipment is in its receipt period (its stage); its cancelled item says so.
    expect(text).toContain('في مدة الاستلام')
    expect(text).toContain('ملغى')
    expect(text).toContain('08/12/2026')
    // The supplier's price before VAT, not its net after the commission.
    const [first, second] = itemRows()
    expect(first).toContain('2000.00')
    expect(text).not.toContain('1900.00')
    // A part the catalogue does not classify shows no tags.
    expect(second).not.toContain('أصلي')
    expect(second).toContain('40.00')
    expect(text).toContain('2040')
  })

  it('says the details are loading, and the error with a retry', async () => {
    const order = shipmentDetails(shipment())
    const wrapper = mount(SupplierOrderDetailsDrawer, {
      props: { open: true, order, details: null, loading: true },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    await nextTick()
    expect(document.body.textContent).toContain('جارٍ تحميل تفاصيل الطلب…')

    await wrapper.setProps({ loading: false, error: 'الشحنة غير موجودة.' })
    expect(document.body.textContent).toContain('الشحنة غير موجودة.')
    const retry = [...document.body.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('المحاولة'),
    )
    retry?.click()
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })
})
