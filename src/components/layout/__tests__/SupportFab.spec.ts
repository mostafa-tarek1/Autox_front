import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import SupportFab from '@/components/layout/SupportFab.vue'
import { resetPublicContacts } from '@/composables/usePublicContacts'
import { i18n } from '@/plugins/i18n'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  resetPublicContacts()
})

async function mountFab(handler: (request: RecordedRequest) => FakeReply) {
  const server = useFakeApi(handler)
  const wrapper = mount(SupportFab, { global: { plugins: [i18n] } })
  mounted.push(wrapper)
  const firstRender = wrapper.html()
  await flushPromises()
  await wrapper.get('button[aria-controls="support-actions"]').trigger('click')
  return { ...server, wrapper, firstRender }
}

describe('the support button', () => {
  it("calls the admin's number from the contact section, read once mounted", async () => {
    const { wrapper, requests, firstRender } = await mountFab((request) =>
      request.path === 'structures/contact'
        ? { data: { phone: '+966 55 123 4567', whatsapp: '', email: '' } }
        : { data: { phone: '+966 500000001', whatsapp: '', email: '' } },
    )

    expect(firstRender).not.toContain('tel:')
    expect(requests.map((request) => request.path).sort()).toEqual([
      'structures/contact',
      'structures/footer',
    ])
    const links = wrapper.findAll('#support-actions a')
    expect(links.map((link) => link.attributes('href'))).toEqual(['tel:+966551234567'])
    expect(links[0]!.attributes('aria-label')).toBe('اتصل بنا')
    expect(wrapper.html()).not.toContain('966500000000')
  })

  it("opens a WhatsApp chat with the admin's number, the footer's standing in for an empty one", async () => {
    const { wrapper } = await mountFab((request) =>
      request.path === 'structures/contact'
        ? { data: { phone: '', whatsapp: '', email: '' } }
        : { data: { phone: '', whatsapp: '0551234567', email: '' } },
    )

    const links = wrapper.findAll('#support-actions a')
    expect(links.map((link) => link.attributes('href'))).toEqual(['https://wa.me/966551234567'])
    expect(links[0]!.attributes('aria-label')).toBe('واتساب')
  })

  it('offers no action without a number', async () => {
    const { wrapper } = await mountFab(() => ({ status: 404 }))

    expect(wrapper.findAll('#support-actions a')).toEqual([])
  })

  it('sits at the inline start: the right edge in Arabic, mirrored in English', () => {
    useFakeApi(() => ({ status: 404 }))
    const wrapper = mount(SupportFab, { global: { plugins: [i18n] } })
    mounted.push(wrapper)

    const classes = wrapper.classes()
    expect(classes).toEqual(expect.arrayContaining(['start-4', 'xl:start-8']))
    expect(classes.filter((name) => /(^|:)(right|left)-/.test(name))).toEqual([])
  })
})
