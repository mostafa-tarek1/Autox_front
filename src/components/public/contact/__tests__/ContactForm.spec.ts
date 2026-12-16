import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import ContactForm from '@/components/public/contact/ContactForm.vue'
import { i18n } from '@/plugins/i18n'

const mounted: VueWrapper[] = []
afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

async function mountForm(handler: (request: RecordedRequest) => FakeReply) {
  const server = useFakeApi(handler)
  const wrapper = mount(ContactForm, { global: { plugins: [i18n, createPinia()] } })
  mounted.push(wrapper)
  await wrapper.get('input[autocomplete="name"]').setValue('تاجر تجريبي')
  await wrapper.get('input[autocomplete="email"]').setValue('trader@example.com')
  return { ...server, wrapper }
}

function fields(wrapper: VueWrapper) {
  return {
    subject: wrapper.findAll('input').find((input) => input.attributes('maxlength') === '150')!,
    message: wrapper.get('textarea'),
  }
}

describe('«تواصل معنا»', () => {
  it("sends the message, then shows the server's answer and empties it", async () => {
    const { wrapper, requests } = await mountForm(() => ({
      status: 201,
      message: 'وصلت رسالتك.',
    }))
    const { subject, message } = fields(wrapper)
    await subject.setValue('مشكلة في الطلب')
    await message.setValue('  لم يصل الطلب حتى الآن.  ')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(requests.map((request) => [request.method, request.path])).toEqual([
      ['POST', 'contact-messages'],
    ])
    expect(requests[0]?.body).toEqual({
      name: 'تاجر تجريبي',
      email: 'trader@example.com',
      subject: 'مشكلة في الطلب',
      message: 'لم يصل الطلب حتى الآن.',
    })
    expect(wrapper.get('[role="status"]').text()).toBe('وصلت رسالتك.')
    expect((message.element as HTMLTextAreaElement).value).toBe('')
  })

  it('sends the screenshot as a file with the fields', async () => {
    const { wrapper, requests } = await mountForm(() => ({ status: 201 }))
    const { subject, message } = fields(wrapper)
    await subject.setValue('صورة')
    await message.setValue('مرفق صورة للمشكلة.')
    const file = new File(['image'], 'problem.png', { type: 'image/png' })
    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file] })
    await input.trigger('change')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const body = requests[0]?.body as FormData
    expect(body).toBeInstanceOf(FormData)
    expect(body.get('subject')).toBe('صورة')
    expect((body.get('attachment') as File).name).toBe('problem.png')
    expect(wrapper.get('[role="status"]').text()).toBe(i18n.global.t('public.contact.sent'))
  })

  it("asks for ten characters, and puts the server's refusal under its field", async () => {
    const { wrapper, requests } = await mountForm(() => ({
      status: 422,
      message: 'تحقق من البيانات.',
      data: [{ email: ['البريد غير مقبول.'] }],
    }))
    const { subject, message } = fields(wrapper)
    await subject.setValue('سؤال')
    await message.setValue('قصيرة')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(requests).toEqual([])
    expect(wrapper.text()).toContain(
      i18n.global.t('public.contact.errors.messageLength', { min: 10 }),
    )

    await message.setValue('رسالة طويلة بما يكفي.')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(requests).toHaveLength(1)
    expect(wrapper.text()).toContain('البريد غير مقبول.')
    expect(wrapper.find('[role="alert"].bg-error\\/10').exists()).toBe(false)
  })
})
