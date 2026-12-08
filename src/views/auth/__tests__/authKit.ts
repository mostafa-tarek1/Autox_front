import { flushPromises, mount, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { defineComponent, type Component } from 'vue'
import { createMemoryHistory, createRouter, type RouteLocationRaw } from 'vue-router'

import { i18n } from '@/plugins/i18n'
import type { TraderAccount } from '@/services/api/auth'

/** Helpers shared by the sign-in, registration and rejected-trader specs. */

const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []

export function authRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/login', name: 'login', component: Page },
      { path: '/register', name: 'register', component: Page },
      { path: '/verify', name: 'verify-otp', component: Page },
      { path: '/pending-approval', name: 'pending-approval', component: Page },
      { path: '/account-rejected', name: 'account-rejected', component: Page },
      { path: '/account-rejected/resubmit', name: 'account-resubmit', component: Page },
      { path: '/account-suspended', name: 'account-suspended', component: Page },
    ],
  })
}

/** Mounts `view` as the page at `location`, then lets its first calls answer. */
export async function mountAt(
  view: Component,
  location: RouteLocationRaw,
  props: Record<string, unknown> = {},
) {
  const router = authRouter()
  const pinia = createPinia()
  await router.push(location)
  const wrapper = mount(view, {
    props,
    global: { plugins: [router, i18n, pinia] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, router, pinia }
}

export function unmountAll(): void {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
}

/** The input a visible label names. */
export function inputLabelled(wrapper: VueWrapper, label: string): DOMWrapper<HTMLInputElement> {
  const element = wrapper.findAll('label').find((candidate) => candidate.text().trim() === label)
  if (!element) {
    throw new Error(`No label «${label}»`)
  }
  return wrapper.find<HTMLInputElement>(`[id="${element.attributes('for')}"]`)
}

export async function attach(input: DOMWrapper<HTMLInputElement>, file: File): Promise<void> {
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
}

export function pdf(name: string): File {
  return new File(['%PDF-1.4'], name, { type: 'application/pdf' })
}

/** The fields of a multipart body, files by name. */
export function formFields(body: unknown): Record<string, string> {
  if (!(body instanceof FormData)) {
    throw new Error('Expected a multipart body')
  }
  return Object.fromEntries(
    [...body.entries()].map(([key, value]) => [key, value instanceof File ? value.name : value]),
  )
}

/** `GET traders/me` for a rejected trader the admin let resubmit. */
export function rejectedAccount(overrides: Partial<TraderAccount> = {}): TraderAccount {
  return {
    id: 7,
    name: 'فهد العتيبي',
    phone: '+966500000000',
    email: 'fahad@example.test',
    status: 'rejected',
    status_label: 'مرفوض',
    status_reason: 'السجل التجاري غير واضح',
    can_use_platform: false,
    can_resubmit: true,
    organization: {
      name: 'مؤسسة النور لقطع الغيار',
      commercial_register: '1010123456',
      vat_number: '300000000000003',
      unified_number: '7001234567',
      national_address: 'RRRD2929، حي النخيل، الرياض',
    },
    default_address: null,
    address_complete: false,
    documents: ['commercial_register', 'vat_certificate', 'national_address'].map((type) => ({
      type,
      type_label: type,
      original_name: `${type}.pdf`,
      uploaded_at: '2026-12-01T10:00:00.000000Z',
    })),
    ...overrides,
  }
}
