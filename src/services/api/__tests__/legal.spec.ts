import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { i18n } from '@/plugins/i18n'
import { hasRichText, parseRichHtml } from '@/services/api/richHtml'
import PrivacyView from '@/views/public/PrivacyView.vue'

const mounted: VueWrapper[] = []
afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

describe('the legal pages', () => {
  it("keeps the editor's tags and safe links, and nothing else of its HTML", () => {
    const html = [
      '<p style="color:red" onclick="steal()">على <strong>جميع</strong> <b>المستخدمين</b>:</p>',
      '<script>steal()</script><style>p{}</style><img src="x" onerror="steal()">',
      '<ul><li><em>التجار</em><ul><li><u>الاسم</u></li></ul></li></ul>',
      '<h2>أ. بين التجار</h2><div><span>نص</span></div>',
      '<a href="javascript:steal()">خطر</a> <a href="https://example.com/x" title="الموقع">رابط</a>',
      '<a href="/privacy">الخصوصية</a><br>',
    ].join('')

    expect(parseRichHtml(html)).toEqual([
      {
        type: 'element',
        tag: 'p',
        children: [
          { type: 'text', text: 'على ' },
          { type: 'element', tag: 'strong', children: [{ type: 'text', text: 'جميع' }] },
          { type: 'text', text: ' ' },
          { type: 'element', tag: 'strong', children: [{ type: 'text', text: 'المستخدمين' }] },
          { type: 'text', text: ':' },
        ],
      },
      {
        type: 'element',
        tag: 'ul',
        children: [
          {
            type: 'element',
            tag: 'li',
            children: [
              { type: 'element', tag: 'em', children: [{ type: 'text', text: 'التجار' }] },
              {
                type: 'element',
                tag: 'ul',
                children: [
                  {
                    type: 'element',
                    tag: 'li',
                    children: [
                      { type: 'element', tag: 'u', children: [{ type: 'text', text: 'الاسم' }] },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      { type: 'element', tag: 'h3', children: [{ type: 'text', text: 'أ. بين التجار' }] },
      { type: 'text', text: 'نص' },
      { type: 'text', text: 'خطر' },
      { type: 'text', text: ' ' },
      {
        type: 'element',
        tag: 'a',
        href: 'https://example.com/x',
        external: true,
        title: 'الموقع',
        children: [{ type: 'text', text: 'رابط' }],
      },
      {
        type: 'element',
        tag: 'a',
        href: '/privacy',
        external: false,
        children: [{ type: 'text', text: 'الخصوصية' }],
      },
      { type: 'element', tag: 'br', children: [] },
    ])
    expect(parseRichHtml(null)).toEqual([])
    expect(hasRichText(parseRichHtml('<p><br></p>'))).toBe(false)
  })

  it("shows the page as the admin published it, each block a numbered section", async () => {
    const { requests } = useFakeApi(() => ({
      data: {
        main_title: 'سياسة الخصوصية',
        desc1: '<p><br></p>',
        blocks: [
          { title: 'مقدمة', description: '<p>مرحبًا بك في <strong>Parts X</strong>.</p>' },
          { title: 'نطاق التطبيق', description: '<ul><li>التجار.</li><li>الموردون.</li></ul>' },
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
    expect(wrapper.get('article strong').text()).toBe('Parts X')
    // The emptied introduction adds nothing above the first section.
    expect(wrapper.get('article').element.firstElementChild?.tagName).toBe('SECTION')
  })
})
