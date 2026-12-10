import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { i18n } from '@/plugins/i18n'

const mounted: VueWrapper[] = []

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

function mountDialog(props: { loading?: boolean; error?: string } = {}) {
  const wrapper: VueWrapper = mount(ConfirmDialog, {
    props: {
      open: true,
      title: 'حذف العنوان؟',
      hint: 'لا يمكن التراجع عن ذلك.',
      confirmLabel: 'نعم',
      cancelLabel: 'لا',
      ...props,
      'onUpdate:open': (value: boolean) => wrapper.setProps({ open: value }),
    },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  return wrapper
}

function dialog(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>('[role="dialog"]')
}

function button(label: string): HTMLButtonElement {
  return [...document.body.querySelectorAll('button')].find(
    (candidate) => candidate.textContent?.trim() === label,
  )!
}

describe('ConfirmDialog', () => {
  it('asks the question, labelled by its title, and confirms only on «نعم»', async () => {
    const wrapper = mountDialog()
    await wrapper.vm.$nextTick()

    const title = dialog()!.querySelector('h2')!
    expect(title.textContent).toBe('حذف العنوان؟')
    expect(dialog()!.getAttribute('aria-labelledby')).toBe(title.id)
    expect(dialog()!.textContent).toContain('لا يمكن التراجع عن ذلك.')
    expect(dialog()!.querySelector('[role="alert"]')).toBeNull()

    button('نعم').click()
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('confirm')).toHaveLength(1)
    expect(dialog()).not.toBeNull()
  })

  it('closes on «لا» without confirming', async () => {
    const wrapper = mountDialog()
    await wrapper.vm.$nextTick()

    button('لا').click()
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('confirm')).toBeUndefined()
    expect(wrapper.emitted('update:open')).toEqual([[false]])
    expect(dialog()).toBeNull()
  })

  it('cannot be left while the action runs, and shows its error', async () => {
    const wrapper = mountDialog({ loading: true, error: 'تعذر الحذف' })
    await wrapper.vm.$nextTick()

    expect(button('نعم').getAttribute('aria-busy')).toBe('true')
    expect(button('لا').disabled).toBe(true)
    expect(dialog()!.querySelector('[data-modal-close]')).toBeNull()
    expect(dialog()!.querySelector('[role="alert"]')?.textContent).toBe('تعذر الحذف')
  })
})
