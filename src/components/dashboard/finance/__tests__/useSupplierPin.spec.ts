import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import PinCard from '@/components/dashboard/finance/PinCard.vue'
import { useSupplierPin } from '@/components/dashboard/finance/useSupplierPin'
import { i18n } from '@/plugins/i18n'

afterEach(() => {
  useSupplierPin().markUnlocked()
  document.body.innerHTML = ''
})

const LOCKED_NOTE = 'روابط واتساب مقفولة بسبب محاولات خاطئة كثيرة'

describe('useSupplierPin', () => {
  it('shows the links locked as GET supplier/pin says (spec 025 §3)', async () => {
    let locked = true
    useFakeApi(() => ({ data: { pin: '7391', pin_length: 4, links_locked: locked } }), {
      supplier: { getToken: () => 'supplier-token' },
    })
    const wrapper = mount(PinCard, { global: { plugins: [i18n] }, attachTo: document.body })
    await flushPromises()

    expect(useSupplierPin().linksLocked.value).toBe(true)
    expect(wrapper.text()).toContain(LOCKED_NOTE)
    wrapper.unmount()

    // Unlocked since (the PIN was changed elsewhere): the note goes.
    locked = false
    const again = mount(PinCard, { global: { plugins: [i18n] }, attachTo: document.body })
    await flushPromises()

    expect(useSupplierPin().linksLocked.value).toBe(false)
    expect(again.text()).not.toContain(LOCKED_NOTE)
    again.unmount()
  })

  it('shows on the profile that a link answered locked, until the PIN is changed', async () => {
    const { requests } = useFakeApi(
      (request) => {
        if (request.path === 'supplier/pin/code') {
          return { data: { otp_token: 'pin-otp', code_length: 4 } }
        }
        return { data: { pin: request.method === 'PUT' ? '2846' : '7391', pin_length: 4 } }
      },
      { supplier: { getToken: () => 'supplier-token' } },
    )
    useSupplierPin().markLocked()
    const wrapper = mount(PinCard, { global: { plugins: [i18n] }, attachTo: document.body })
    await flushPromises()
    expect(wrapper.text()).toContain(LOCKED_NOTE)

    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'تعديل')!
      .trigger('click')
    await flushPromises()
    const typeIn = async (value: string) => {
      const dialog = [...document.querySelectorAll('[role="dialog"]')].at(-1)!
      const input = dialog.querySelector('input') as HTMLInputElement
      input.value = value
      input.dispatchEvent(new Event('input'))
      await flushPromises()
      return dialog
    }
    await typeIn('1234')
    const modal = await typeIn('2846')
    ;(modal.querySelector('button[type="submit"]') as HTMLButtonElement).click()
    await flushPromises()

    expect(requests.at(-1)?.method).toBe('PUT')
    expect(useSupplierPin().linksLocked.value).toBe(false)
    expect(wrapper.text()).not.toContain(LOCKED_NOTE)
    wrapper.unmount()
  })
})
