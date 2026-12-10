import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import AccountAddressesView from '@/views/account/AccountAddressesView.vue'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

async function mountAddresses(onDelete?: () => FakeReply) {
  const server = useFakeApi((request) => {
    if (request.method === 'DELETE' && onDelete) {
      return onDelete()
    }
    if (request.path === 'traders/me/addresses') {
      return {
        data: {
          addresses: [
            {
              id: 7,
              delivery_city: { id: 1, name: 'الرياض' },
              address: 'حي العليا',
              is_default: true,
            },
          ],
          max: 10,
        },
      }
    }
    if (request.path === 'cities') {
      return { data: [{ id: 1, name: 'الرياض' }] }
    }
    return { status: 404 }
  })
  const wrapper = mount(AccountAddressesView, {
    global: { plugins: [i18n, createPinia()] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return Object.assign(wrapper, server)
}

function submitButton(): HTMLButtonElement {
  return document.body.querySelector<HTMLButtonElement>('[role="dialog"] button[type="submit"]')!
}

describe('«عناوين الشحن»', () => {
  it('saves an edited address with «تعديل», as the design and the bank modal do', async () => {
    const wrapper = await mountAddresses()

    await wrapper.get('button[aria-label^="تعديل"]').trigger('click')
    await flushPromises()

    expect(document.body.querySelector('#address-form-title')?.textContent).toContain('تعديل')
    expect(submitButton().textContent?.trim()).toBe('تعديل')
  })

  it('keeps «اضافة» on a new address', async () => {
    const wrapper = await mountAddresses()

    const add = wrapper
      .findAll('button')
      .find((button) => button.text() === i18n.global.t('account.addresses.add'))
    await add!.trigger('click')
    await flushPromises()

    expect(submitButton().textContent?.trim()).toBe(i18n.global.t('account.addresses.submitAdd'))
  })
})

function dialogButton(label: string): HTMLButtonElement | undefined {
  return [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    (button) => button.textContent?.trim() === label,
  )
}

describe('«حذف» an address', () => {
  it('asks first, and keeps the address on «لا»', async () => {
    const wrapper = await mountAddresses(() => ({ data: { addresses: [], max: 10 } }))

    await wrapper.get('button[aria-label="حذف العنوان 1"]').trigger('click')
    await flushPromises()

    expect(document.body.querySelector('[role="dialog"] h2')?.textContent).toBe('حذف العنوان؟')
    expect(wrapper.requests.some((request) => request.method === 'DELETE')).toBe(false)

    dialogButton('لا')!.click()
    await flushPromises()

    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(wrapper.requests.some((request) => request.method === 'DELETE')).toBe(false)
    expect(wrapper.text()).toContain('حي العليا')
  })

  it('deletes on «نعم» and closes the dialog', async () => {
    const wrapper = await mountAddresses(() => ({ data: { addresses: [], max: 10 } }))

    await wrapper.get('button[aria-label="حذف العنوان 1"]').trigger('click')
    await flushPromises()
    dialogButton('نعم، احذف العنوان')!.click()
    await flushPromises()

    expect(wrapper.requests.find((request) => request.method === 'DELETE')?.path).toBe(
      'traders/me/addresses/7',
    )
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(wrapper.text()).not.toContain('حي العليا')
    expect(wrapper.text()).toContain(i18n.global.t('account.addresses.empty'))
  })

  it("stays open with the API's message when the deletion is refused", async () => {
    const wrapper = await mountAddresses(() => ({ status: 409, message: 'تعذر حذف العنوان.' }))

    await wrapper.get('button[aria-label="حذف العنوان 1"]').trigger('click')
    await flushPromises()
    dialogButton('نعم، احذف العنوان')!.click()
    await flushPromises()

    expect(document.body.querySelector('[role="dialog"] [role="alert"]')?.textContent).toBe(
      'تعذر حذف العنوان.',
    )
    expect(wrapper.text()).toContain('حي العليا')
  })
})
