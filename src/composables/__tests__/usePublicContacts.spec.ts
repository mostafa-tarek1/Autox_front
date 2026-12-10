import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import {
  resetPublicContacts,
  toSocialLinks,
  usePublicContacts,
  whatsappLink,
} from '@/composables/usePublicContacts'

const mounted: VueWrapper[] = []
afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  resetPublicContacts()
})

describe('the public contacts', () => {
  it('links a WhatsApp chat with the country code, however the admin typed the number', () => {
    expect(whatsappLink('+966 55 123 4567')).toBe('https://wa.me/966551234567')
    expect(whatsappLink('00966551234567')).toBe('https://wa.me/966551234567')
    expect(whatsappLink('0551234567')).toBe('https://wa.me/966551234567')
  })

  it("finds the design's network by the icon name or the address, and drops the others", () => {
    expect(
      toSocialLinks([
        { url: 'https://instagram.com/partsx', icon: null },
        { url: 'https://x.com/partsx', icon: null },
        { url: 'https://example.com/a', icon: 'facebook' },
        { url: 'https://www.snapchat.com/add/x', icon: '' },
        { url: 'https://tiktok.com/@partsx', icon: 'tiktok' },
        { url: 'https://example.com/b', icon: 'brand-x' },
        { url: 'https://example.com/c', icon: 'brand-snapchat' },
      ]).map((link) => [link.name, link.href]),
    ).toEqual([
      ['Instagram', 'https://instagram.com/partsx'],
      ['X', 'https://x.com/partsx'],
      ['Facebook', 'https://example.com/a'],
      ['Snapchat', 'https://www.snapchat.com/add/x'],
      ['X', 'https://example.com/b'],
      ['Snapchat', 'https://example.com/c'],
    ])
  })

  it("reads them once for every part of the page, the footer's standing in for an empty contact", async () => {
    const { requests } = useFakeApi((request) =>
      request.path === 'structures/contact'
        ? { data: { phone: '', whatsapp: '', email: 'help@example.com' } }
        : {
            data: {
              phone: '+966 500000000',
              whatsapp: '',
              email: 'footer@example.com',
              social_links: [{ url: 'https://instagram.com/partsx', icon: 'brand-instagram' }],
              vat_number: ' 300000000000003 ',
            },
          },
    )
    let first!: ReturnType<typeof usePublicContacts>
    let second!: ReturnType<typeof usePublicContacts>
    const Probe = defineComponent({
      setup() {
        first = usePublicContacts()
        second = usePublicContacts()
        return () => null
      },
    })
    mounted.push(mount(Probe))
    await flushPromises()

    expect(requests.map((request) => request.path).sort()).toEqual([
      'structures/contact',
      'structures/footer',
    ])
    expect(first.email.value).toBe('help@example.com')
    expect(first.phone.value).toBe('+966 500000000')
    expect(first.phoneHref.value).toBe('tel:+966500000000')
    expect(second.socials.value.map((link) => link.name)).toEqual(['Instagram'])
    expect(second.vatNumber.value).toBe('300000000000003')
  })
})
