import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import PinCard from '@/components/dashboard/finance/PinCard.vue'
import { i18n } from '@/plugins/i18n'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

const codeReply: FakeReply = {
  data: {
    otp_token: 'pin-otp',
    identifier: '+966500000000',
    masked_identifier: '+966******000',
    channel: 'phone',
    code_length: 4,
    expires_at: '2026-12-09T10:05:00.000000Z',
  },
}

async function mountCard(handler: (request: RecordedRequest) => FakeReply) {
  const server = useFakeApi(handler, { supplier: { getToken: () => 'supplier-token' } })
  const wrapper = mount(PinCard, { global: { plugins: [i18n] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, ...server }
}

const dialogs = () => [...document.querySelectorAll('[role="dialog"]')] as HTMLElement[]

async function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

async function clickEdit(wrapper: VueWrapper) {
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'تعديل')!
    .trigger('click')
  await flushPromises()
}

/** The new PIN dialog: its field, then «تأكيد». */
async function submitNewPin(pin: string) {
  const modal = dialogs().at(-1)!
  await type(modal.querySelector('input') as HTMLInputElement, pin)
  ;(modal.querySelector('button[type="submit"]') as HTMLButtonElement).click()
  await flushPromises()
}

describe('PinCard', () => {
  it('reads the PIN with the supplier token and shows it only when asked', async () => {
    const { wrapper, requests } = await mountCard(() => ({ data: { pin: '7391', pin_length: 4 } }))

    expect(requests[0]?.path).toBe('supplier/pin')
    expect(requests[0]?.headers.get('Authorization')).toBe('Bearer supplier-token')
    expect(wrapper.text()).toContain('****')
    expect(wrapper.text()).not.toContain('7391')

    await wrapper.find('button[aria-pressed]').trigger('click')
    expect(wrapper.text()).toContain('7391')
  })

  it('says when the supplier has not picked a PIN yet', async () => {
    const { wrapper } = await mountCard(() => ({ data: { pin: null, pin_length: 4 } }))

    expect(wrapper.text()).toContain('لم تختر رمز PIN بعد')
  })

  it('changes the PIN with the SMS code, sent once the new PIN is confirmed', async () => {
    const { wrapper, requests } = await mountCard((request) => {
      if (request.path === 'supplier/pin/code') {
        return codeReply
      }
      if (request.method === 'PUT') {
        return { message: 'تم حفظ رمز PIN.', data: { pin: '2846', pin_length: 4 } }
      }
      return { data: { pin: '7391', pin_length: 4 } }
    })

    await clickEdit(wrapper)
    // «تعديل» alone sends no SMS: the new PIN comes first.
    expect(requests.map((request) => request.path)).toEqual(['supplier/pin'])
    await submitNewPin('2846')
    expect(requests.at(-1)).toMatchObject({ method: 'POST', path: 'supplier/pin/code' })
    await type(dialogs().at(-1)!.querySelector('input') as HTMLInputElement, '1234')

    expect(requests.at(-1)).toMatchObject({
      method: 'PUT',
      path: 'supplier/pin',
      body: { pin: '2846', otp_token: 'pin-otp', code: '1234' },
    })
    expect(document.body.textContent).toContain('تم تحديث رمز PIN')
    await wrapper.find('button[aria-pressed]').trigger('click')
    expect(wrapper.text()).toContain('2846')
  })

  it('asks for the code again after a wrong one, keeping the new PIN', async () => {
    let saves = 0
    const { wrapper, requests } = await mountCard((request) => {
      if (request.path === 'supplier/pin/code') {
        return codeReply
      }
      if (request.method === 'PUT') {
        saves += 1
        return saves === 1
          ? { status: 400, message: 'رمز التحقق غير صحيح أو منتهي الصلاحية' }
          : { data: { pin: '2846', pin_length: 4 } }
      }
      return { data: { pin: '7391', pin_length: 4 } }
    })

    await clickEdit(wrapper)
    await submitNewPin('2846')
    const codeInput = () => dialogs().at(-1)!.querySelector('input') as HTMLInputElement
    await type(codeInput(), '0000')
    // The code dialog stays with its error; the next code saves the same PIN.
    expect(dialogs().at(-1)!.textContent).toContain('رمز التحقق غير صحيح أو منتهي الصلاحية')
    await type(codeInput(), '1234')
    ;(dialogs().at(-1)!.querySelector('button[type="submit"]') as HTMLButtonElement).click()
    await flushPromises()

    const puts = requests.filter((request) => request.method === 'PUT')
    expect(puts.map((request) => request.body)).toEqual([
      { pin: '2846', otp_token: 'pin-otp', code: '0000' },
      { pin: '2846', otp_token: 'pin-otp', code: '1234' },
    ])
    expect(document.body.textContent).toContain('تم تحديث رمز PIN')
  })

  it('asks for the PIN again when the server refuses it, without a new code', async () => {
    const { wrapper, requests } = await mountCard((request) => {
      if (request.path === 'supplier/pin/code') {
        return codeReply
      }
      if (request.method === 'PUT') {
        return {
          status: 422,
          message: 'رمز PIN ضعيف',
          data: [{ pin: ['اختر رمزًا غير متسلسل'] }],
        }
      }
      return { data: { pin: '7391', pin_length: 4 } }
    })

    await clickEdit(wrapper)
    await submitNewPin('1234')
    await type(dialogs().at(-1)!.querySelector('input') as HTMLInputElement, '5555')

    const open = dialogs().at(-1)!
    expect(open.textContent).toContain('اختر رمزًا غير متسلسل')
    expect(open.querySelector('input')?.getAttribute('maxlength')).toBe('4')
    expect(document.body.textContent).not.toContain('تم تحديث رمز PIN')
    expect(requests.filter((request) => request.path === 'supplier/pin/code')).toHaveLength(1)
  })
})
