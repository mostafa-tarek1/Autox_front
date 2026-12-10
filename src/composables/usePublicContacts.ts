import { computed, onMounted, ref, type Component } from 'vue'

import FacebookIcon from '@/assets/icons/facebook-02--duotone-rounded.svg'
import InstagramIcon from '@/assets/icons/instagram--duotone-rounded.svg'
import XIcon from '@/assets/icons/new-twitter--duotone-rounded.svg'
import SnapchatIcon from '@/assets/icons/snapchat--duotone-rounded.svg'
import {
  fetchFooterContact,
  fetchSupportContact,
  type FooterContact,
  type SupportContact,
} from '@/services/api/auth'

export interface SocialLink {
  name: string
  href: string
  icon: Component
}

/** The design's four networks, found by the link's icon name or its address (X last: it is short). */
const NETWORKS: Array<{ name: string; icon: Component; match: RegExp }> = [
  { name: 'Facebook', icon: FacebookIcon, match: /facebook|fb\.com/i },
  { name: 'Instagram', icon: InstagramIcon, match: /instagram/i },
  { name: 'Snapchat', icon: SnapchatIcon, match: /snapchat/i },
  { name: 'X', icon: XIcon, match: /twitter|brand-x$|(^|[/.])x(\.com)?($|\/)/i },
]

export function toSocialLinks(links: FooterContact['social_links']): SocialLink[] {
  return (links ?? []).flatMap((link) => {
    const network = NETWORKS.find(
      (entry) => entry.match.test(link.icon ?? '') || entry.match.test(link.url),
    )
    return network ? [{ name: network.name, href: link.url, icon: network.icon }] : []
  })
}

interface Contacts {
  contact: SupportContact | null
  footer: FooterContact | null
}

/** One read per visit: the footer is on every page. Browser only. */
let pending: Promise<Contacts> | null = null

function loadContacts(): Promise<Contacts> {
  pending ??= Promise.allSettled([fetchSupportContact(), fetchFooterContact()]).then(
    ([contact, footer]) => {
      const contacts = {
        contact: contact.status === 'fulfilled' ? contact.value : null,
        footer: footer.status === 'fulfilled' ? footer.value : null,
      }
      if (!contacts.contact && !contacts.footer) {
        pending = null
      }
      return contacts
    },
  )
  return pending
}

/** Forgets the last read, for tests. */
export function resetPublicContacts(): void {
  pending = null
}

/**
 * The admin's phone, email and social links, and the VAT number, read once mounted: the contact
 * section's (`GET structures/contact`), the footer's (`GET structures/footer`) standing in for an
 * empty one. The server render has none, so a value waits for the browser.
 */
export function usePublicContacts() {
  const contacts = ref<Contacts>({ contact: null, footer: null })

  onMounted(async () => {
    contacts.value = await loadContacts()
  })

  function field(name: 'phone' | 'email' | 'whatsapp'): string {
    const { contact, footer } = contacts.value
    return contact?.[name]?.trim() || footer?.[name]?.trim() || ''
  }

  const phone = computed(() => field('phone'))
  const email = computed(() => field('email'))
  const whatsapp = computed(() => field('whatsapp'))
  const phoneHref = computed(() => `tel:${phone.value.replace(/[^\d+]/g, '')}`)
  const whatsappHref = computed(() => whatsappLink(whatsapp.value))
  const socials = computed(() => toSocialLinks(contacts.value.footer?.social_links))
  const vatNumber = computed(() => contacts.value.footer?.vat_number?.trim() ?? '')

  return { phone, phoneHref, email, whatsapp, whatsappHref, socials, vatNumber }
}

/**
 * A WhatsApp chat link (`https://wa.me/<international number>`). The admin may type the number
 * as `+966…`, `00966…` or a Saudi local `05…`: wa.me takes the country code without `+` or `00`.
 */
export function whatsappLink(number: string): string {
  let digits = number.replace(/\D/g, '')
  if (digits.startsWith('00')) {
    digits = digits.slice(2)
  } else if (/^05\d{8}$/.test(digits)) {
    digits = `966${digits.slice(1)}`
  }
  return `https://wa.me/${digits}`
}
