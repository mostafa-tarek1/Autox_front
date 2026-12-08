import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import { parseLegalText } from '@/services/api/legal'
import PrivacyView from '@/views/public/PrivacyView.vue'

const mounted: VueWrapper[] = []
afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

describe('the legal pages', () => {
  it("reads the admin's plain text as the design's blocks", () => {
    const text = [
      'تسري هذه السياسة على **جميع** المستخدمين:',
      '- التجار.',
      '- البيانات:',
      '  - الاسم.',
      '  - البريد.',
      '',
      '### أ. بين التجار',
      '1. أولًا.',
      '2. ثانيًا.',
      'فقرة أخيرة.',
    ].join('\n')

    expect(parseLegalText(text)).toEqual([
      { type: 'paragraph', text: 'تسري هذه السياسة على **جميع** المستخدمين:' },
      { type: 'list', items: ['التجار.', { text: 'البيانات:', items: ['الاسم.', 'البريد.'] }] },
      { type: 'subheading', text: 'أ. بين التجار' },
      { type: 'list', ordered: true, items: ['أولًا.', 'ثانيًا.'] },
      { type: 'paragraph', text: 'فقرة أخيرة.' },
    ])
    expect(parseLegalText(null)).toEqual([])
  })

  it("shows the page as the admin published it, each block a numbered section", async () => {
    const { requests } = useFakeApi(() => ({
      data: {
        main_title: 'سياسة الخصوصية',
        desc1: '',
        blocks: [
          { title: 'مقدمة', description: 'مرحبًا بك في Parts X.' },
          { title: 'نطاق التطبيق', description: '- التجار.\n- الموردون.' },
        ],
      },
    }))
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', name: 'home', component: defineComponent({ render: () => null }) }],
    })
    const wrapper = mount(PrivacyView, { global: { plugins: [router, i18n] } })
    mounted.push(wrapper)
    expect(wrapper.text()).toContain(i18n.global.t('public.legal.loading'))
    await flushPromises()

    expect(requests.map((request) => request.path)).toEqual(['structures/privacy_policy'])
    expect(wrapper.findAll('article h2').map((title) => title.text())).toEqual([
      '1. مقدمة',
      '2. نطاق التطبيق',
    ])
    expect(wrapper.findAll('article li').map((item) => item.text())).toEqual(['التجار.', 'الموردون.'])
  })
})
