import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import AccountAddressesView from '@/views/account/AccountAddressesView.vue'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

async function mountAddresses() {
  useFakeApi((request) => {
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
  return wrapper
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
