import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import QuotesTable from '@/components/dashboard/quotes/QuotesTable.vue'
import type { SupplierQuote } from '@/components/dashboard/quotes/types'
import { i18n } from '@/plugins/i18n'

function quote(overrides: Partial<SupplierQuote> = {}): SupplierQuote {
  return {
    reference: 'K7M2Q9XH4P',
    status: 'awaitingOffer',
    createdAt: '2026-11-20T09:00:00.000000Z',
    offeredPrice: null,
    hasOffer: false,
    canQuote: true,
    canWithdraw: false,
    items: null,
    offer: null,
    ...overrides,
  }
}

describe('dashboard QuotesTable', () => {
  it('renders one row per quote with its status and emits view with that quote', async () => {
    const quotes = [
      quote(),
      quote({
        reference: 'ABCDEFGH23',
        status: 'offerSent',
        createdAt: '2026-11-22T11:30:00.000000Z',
        offeredPrice: 1584.16,
        hasOffer: true,
      }),
    ]
    const wrapper = mount(QuotesTable, { props: { quotes }, global: { plugins: [i18n] } })
    const rows = wrapper.findAll('tbody tr')

    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('#K7M2Q9XH4P')
    expect(rows[0]!.text()).toContain('بانتظار عرضك')
    // The invitation's date always; a dash for the price without an offer.
    expect(rows[0]!.text()).toContain('20/11/2026')
    expect(rows[0]!.text()).toContain('—')
    expect(rows[1]!.text()).toContain('1584.16')
    expect(rows[1]!.text()).toContain('22/11/2026')
    expect(rows[1]!.text()).toContain('تم ارسال العرض')
    await rows[1]!.find('button').trigger('click')
    expect(wrapper.emitted('view')).toEqual([[quotes[1]]])
  })

  it('says so when there is no request, in the table and in the cards', () => {
    const wrapper = mount(QuotesTable, { props: { quotes: [] }, global: { plugins: [i18n] } })

    expect(wrapper.findAll('li')[0]!.text()).toBe('لا توجد طلبات عروض اسعار حاليا')
    expect(wrapper.get('tbody').text()).toBe('لا توجد طلبات عروض اسعار حاليا')
  })
})
