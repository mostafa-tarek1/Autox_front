import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import WithdrawDrawer from '@/components/dashboard/finance/WithdrawDrawer.vue'
import { i18n } from '@/plugins/i18n'

function mountDrawer() {
  const wrapper = mount(WithdrawDrawer, {
    props: { open: false, withdrawable: 250 },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  return wrapper
}

const dialog = () => document.querySelector('[role="dialog"]') as HTMLElement
const button = (label: string) =>
  [...dialog().querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === label,
  ) as HTMLButtonElement

async function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('WithdrawDrawer', () => {
  it('offers only the approved accounts, with the default one selected', async () => {
    const wrapper = mountDrawer()
    await wrapper.setProps({ open: true })
    await flushPromises()
    const radios = [...dialog().querySelectorAll('input[type="radio"]')] as HTMLInputElement[]

    expect(radios.map((radio) => radio.value)).toEqual(['bank-1', 'bank-2'])
    expect(radios.find((radio) => radio.checked)?.value).toBe('bank-1')
    wrapper.unmount()
  })

  it('rejects an amount above the withdrawable balance', async () => {
    const wrapper = mountDrawer()
    await wrapper.setProps({ open: true })
    await flushPromises()

    await type(dialog().querySelector('input[inputmode="decimal"]')!, '300')
    button('ارسال الطلب').click()
    await flushPromises()

    expect(dialog().textContent).toContain('المبلغ اكبر من الرصيد القابل للسحب')
    expect(wrapper.emitted('submitted')).toBeUndefined()
    wrapper.unmount()
  })

  it('sends a new account for review instead of selecting it', async () => {
    const wrapper = mountDrawer()
    await wrapper.setProps({ open: true })
    await flushPromises()
    const accountsBefore = dialog().querySelectorAll('input[type="radio"]').length

    button('اضف حساب اخر').click()
    await flushPromises()
    const select = dialog().querySelector('select') as HTMLSelectElement
    select.selectedIndex = 1
    select.dispatchEvent(new Event('change'))
    const [beneficiary, iban] = [...dialog().querySelectorAll('input')] as HTMLInputElement[]
    await type(beneficiary!, 'شركة الاختبار')
    await type(iban!, 'SA0380000000608010167519')
    button('اضافة').click()
    await flushPromises()

    expect(dialog().textContent).toContain('تم ارسال بيانات الحساب')
    ;(dialog().querySelector('button') as HTMLButtonElement).click()
    await flushPromises()
    expect(dialog().querySelectorAll('input[type="radio"]')).toHaveLength(accountsBefore)
    wrapper.unmount()
  })

  it('asks for the OTP before sending the request', async () => {
    vi.useFakeTimers()
    const wrapper = mountDrawer()
    await wrapper.setProps({ open: true })
    await flushPromises()

    await type(dialog().querySelector('input[inputmode="decimal"]')!, '100')
    button('ارسال الطلب').click()
    await flushPromises()
    expect(wrapper.emitted('submitted')).toBeUndefined()

    const otp = [...document.querySelectorAll('[role="dialog"]')].at(-1) as HTMLElement
    for (const box of otp.querySelectorAll('input')) {
      await type(box as HTMLInputElement, '5')
    }
    ;(otp.querySelector('button[type="submit"]') as HTMLButtonElement).click()
    await vi.advanceTimersByTimeAsync(1000)
    await flushPromises()

    expect(wrapper.emitted('submitted')?.[0]?.[0]).toMatchObject({ amount: 100 })
    wrapper.unmount()
    vi.useRealTimers()
  })
})
