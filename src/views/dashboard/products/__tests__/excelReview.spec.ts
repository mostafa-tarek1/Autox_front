import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useFakeApi, type FakeReply, type RecordedRequest } from '@/__tests__/support/fakeApi'
import ProductsSuccessModal from '@/components/dashboard/products/ProductsSuccessModal.vue'
import BasePagination from '@/components/ui/BasePagination.vue'
import { i18n } from '@/plugins/i18n'
import type {
  CatalogImport,
  ImportReviewRow,
  ImportSummary,
} from '@/services/api/supplier/products'
import ExcelReviewView from '@/views/dashboard/products/ExcelReviewView.vue'

/** 025 §12 (C-261): the file is read, reviewed, then confirmed or discarded. */
const Page = defineComponent({ render: () => null })
const mounted: VueWrapper[] = []
const SUPPLIER = { supplier: { getToken: () => 'supplier-token' } }
const IMPORT = 'supplier/offers/imports/7'

afterEach(() => {
  mounted.splice(0).forEach((wrapper) => wrapper.unmount())
  // A language switch is undone once nothing watches it, even when its test failed midway.
  i18n.global.locale.value = 'ar'
  vi.useRealTimers()
  vi.restoreAllMocks()
})

async function mountReview(handler: (request: RecordedRequest) => FakeReply) {
  const server = useFakeApi(handler, SUPPLIER)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/dashboard/products', name: 'dashboard-products', component: Page },
      { path: '/dashboard/products/excel-review', name: 'dashboard-excel-review', component: Page },
    ],
  })
  await router.replace('/dashboard/products/excel-review?import=7')
  const wrapper = mount(ExcelReviewView, {
    global: { plugins: [router, i18n, createPinia()], stubs: { teleport: true } },
  })
  mounted.push(wrapper)
  await flushPromises()
  return { ...server, wrapper, router }
}

function importAt(
  status: CatalogImport['status'],
  summary: ImportSummary | null,
  overrides: Partial<CatalogImport> = {},
): CatalogImport {
  return {
    id: 7,
    kind: 'supplier_offers',
    original_name: 'stock.xlsx',
    status,
    status_label: status,
    summary,
    row_errors: [],
    row_warnings: [],
    confirmed_at: null,
    expires_at: status === 'review' ? '2027-01-16T10:00:00.000000Z' : null,
    started_at: '2026-12-09T08:00:00.000000Z',
    finished_at: null,
    created_at: '2026-12-09T08:00:00.000000Z',
    ...overrides,
  }
}

const reviewSummary = (overrides: ImportSummary = {}): ImportSummary => ({
  rows: 5,
  valid: 3,
  invalid: 2,
  removed: 0,
  new_parts: 1,
  warnings: 1,
  ...overrides,
})

function row(line: number, overrides: Partial<ImportReviewRow> = {}): ImportReviewRow {
  return {
    row: line,
    number: `81110-06A${line}`,
    name: 'فلتر زيت',
    type: 'اصلي',
    type_label: 'أصلي',
    brand: 'تويوتا',
    origin: 'اليابان',
    price: '150.00',
    quantity: 4,
    quantity_given: true,
    status: 'valid',
    error: null,
    warnings: [],
    action: 'create',
    ...overrides,
  }
}

const REVIEW_ROWS: ImportReviewRow[] = [
  row(3, {
    number: 'AB-2',
    quantity: null,
    status: 'invalid',
    error: 'يجب أن تكون الكمية رقمًا صحيحًا.',
    action: null,
  }),
  row(14, {
    number: 'AB-1',
    price: null,
    status: 'invalid',
    error: 'يجب أن يكون السعر مبلغًا موجبًا.',
    action: null,
  }),
  row(2, { action: 'new_part' }),
  row(4, {
    quantity: null,
    action: 'update',
    warnings: ['الاسم في الملف يختلف عن الكتالوج؛ يبقى اسم الكتالوج.'],
  }),
  row(5, { type: '', type_label: null }),
]

const rowsPage = (rows: ImportReviewRow[], lastPage = 1) => ({
  data: { rows, meta: { current_page: 1, last_page: lastPage, total: rows.length } },
})

function buttonWith(wrapper: VueWrapper, text: string) {
  const button = wrapper.findAll('button').find((candidate) => candidate.text() === text)
  if (!button) {
    throw new Error(`No button «${text}»`)
  }
  return button
}

const paths = (requests: RecordedRequest[]) =>
  requests.map((request) => `${request.method} ${request.path}`)

/** The texts of the links back to «قطع الغيار» (the header's arrow has none). */
const backLinks = (wrapper: VueWrapper) =>
  wrapper.findAll('a[href="/dashboard/products"]').map((link) => link.text())

describe('«مراجعة نتائج Excel»', () => {
  it('follows the file while it is read, then lists its rows for review', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let reads = 0
    const { wrapper, requests } = await mountReview((request) => {
      if (request.path.startsWith(`${IMPORT}/rows`)) {
        return rowsPage(REVIEW_ROWS)
      }
      reads += 1
      return {
        data: reads === 1 ? importAt('processing', null) : importAt('review', reviewSummary()),
      }
    })

    expect(wrapper.text()).toContain('جارٍ معالجة الملف')
    expect(buttonWith(wrapper, 'تأكيد واضافة').attributes('disabled')).toBeDefined()
    vi.advanceTimersByTime(3_000)
    await flushPromises()

    expect(paths(requests)).toEqual([`GET ${IMPORT}`, `GET ${IMPORT}`, `GET ${IMPORT}/rows?page=1`])
    const text = wrapper.text()
    expect(text).toContain('الصفوف الجاهزة للإضافة: 3')
    expect(text).toContain('يوجد خطأ في الصفوف رقم 3, 14')
    expect(text).toContain('قطع غير موجودة في الكتالوج: 1')
    expect(text).toContain('يُلغى الملف تلقائيًا إذا لم تؤكده قبل 16/01/2027 1:00 PM')

    const items = wrapper.findAll('li')
    expect(items.map((item) => item.find('[dir="ltr"]').text())).toEqual([
      'AB-2',
      'AB-1',
      '81110-06A2',
      '81110-06A4',
      '81110-06A5',
    ])
    expect(items[0]!.text()).toContain('يجب أن تكون الكمية رقمًا صحيحًا.')
    expect(items[0]!.text()).toContain('غير محددة')
    expect(items[1]!.text()).toContain('يجب أن يكون السعر مبلغًا موجبًا.')
    expect(items[1]!.find('[dir="ltr"]').classes()).toContain('text-error')
    expect(items[2]!.text()).toContain('فلتر زيت')
    expect(items[2]!.text()).toContain('أصلي')
    expect(items[2]!.text()).toContain('150.00')
    expect(items[2]!.text()).toContain('قطعة جديدة تراجعها الإدارة')
    // A blank quantity clears the offer's when the file has the column (C-264).
    expect(items[3]!.text()).toContain('ستُمسح الكمية')
    expect(items[3]!.text()).toContain('الاسم في الملف يختلف عن الكتالوج؛ يبقى اسم الكتالوج.')
    expect(items[3]!.text()).toContain('تحديث عرضك الحالي')
    expect(items[4]!.text()).toContain('—')
    expect(items.every((item) => item.find('button[aria-label^="حذف الصف"]').exists())).toBe(true)
    expect(buttonWith(wrapper, 'تأكيد واضافة').attributes('disabled')).toBeUndefined()

    vi.advanceTimersByTime(10_000)
    await flushPromises()
    expect(requests).toHaveLength(3)
  })

  it('removes a row, then shows the counters and the rows the API has left', async () => {
    let removed = false
    const { wrapper, requests } = await mountReview((request) => {
      if (request.method === 'DELETE') {
        removed = true
        return {
          message: 'تم حذف الصف من الملف.',
          data: importAt('review', reviewSummary({ valid: 3, invalid: 1, removed: 1 })),
        }
      }
      if (request.path.startsWith(`${IMPORT}/rows`)) {
        return rowsPage(removed ? REVIEW_ROWS.filter((entry) => entry.row !== 14) : REVIEW_ROWS)
      }
      return { data: importAt('review', reviewSummary()) }
    })

    await wrapper.get('button[aria-label="حذف الصف 14"]').trigger('click')
    await flushPromises()

    expect(paths(requests)).toEqual([
      `GET ${IMPORT}`,
      `GET ${IMPORT}/rows?page=1`,
      `DELETE ${IMPORT}/rows/14`,
      `GET ${IMPORT}/rows?page=1`,
    ])
    expect(wrapper.text()).toContain('يوجد خطأ في الصفوف رقم 3')
    expect(wrapper.text()).not.toContain('AB-1')
  })

  it('reads the file and the rows under review again in the new language, on the same page', async () => {
    const { wrapper, requests } = await mountReview((request) => {
      const en = request.headers.get('Accept-Language') === 'en'
      if (request.path.startsWith(`${IMPORT}/rows`)) {
        const page = Number(request.url.searchParams.get('page'))
        return {
          data: {
            rows: [row(page === 2 ? 60 : 2, { type_label: en ? 'Original' : 'أصلي' })],
            meta: { current_page: page, last_page: 2, total: 51 },
          },
        }
      }
      return { data: importAt('review', reviewSummary({ valid: 51, invalid: 0 })) }
    })
    wrapper.getComponent(BasePagination).vm.$emit('update:modelValue', 2)
    await flushPromises()
    expect(wrapper.get('li').text()).toContain('أصلي')

    i18n.global.locale.value = 'en'
    await flushPromises()

    expect(
      requests.map((request) => [request.path, request.headers.get('Accept-Language')]),
    ).toEqual([
      [IMPORT, 'ar'],
      [`${IMPORT}/rows?page=1`, 'ar'],
      [`${IMPORT}/rows?page=2`, 'ar'],
      [IMPORT, 'en'],
      [`${IMPORT}/rows?page=2`, 'en'],
    ])
    expect(wrapper.get('li').text()).toContain('81110-06A60')
    expect(wrapper.get('li').text()).toContain('Original')
  })

  it('goes back a page when the last rows of the page were removed', async () => {
    let page2Rows = [row(60)]
    const { wrapper, requests } = await mountReview((request) => {
      if (request.method === 'DELETE') {
        page2Rows = []
        return { data: importAt('review', reviewSummary({ valid: 50, invalid: 0 })) }
      }
      if (request.path.startsWith(`${IMPORT}/rows`)) {
        const page = Number(request.url.searchParams.get('page'))
        return page === 2
          ? {
              data: {
                rows: page2Rows,
                meta: { current_page: 2, last_page: page2Rows.length ? 2 : 1, total: 50 },
              },
            }
          : rowsPage([row(2)], page2Rows.length ? 2 : 1)
      }
      return { data: importAt('review', reviewSummary({ valid: 51, invalid: 0 })) }
    })

    wrapper.getComponent(BasePagination).vm.$emit('update:modelValue', 2)
    await flushPromises()
    await wrapper.get('button[aria-label="حذف الصف 60"]').trigger('click')
    await flushPromises()

    expect(paths(requests).slice(2)).toEqual([
      `GET ${IMPORT}/rows?page=2`,
      `DELETE ${IMPORT}/rows/60`,
      `GET ${IMPORT}/rows?page=2`,
      `GET ${IMPORT}/rows?page=1`,
    ])
    expect(wrapper.find('button[aria-label="حذف الصف 2"]').exists()).toBe(true)
    expect(wrapper.findComponent(BasePagination).exists()).toBe(false)
  })

  it('confirms, follows the apply, and counts what was added rather than the rows read', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let stage: 'review' | 'queued' | 'completed' = 'review'
    const { wrapper, requests } = await mountReview((request) => {
      if (request.method === 'POST') {
        stage = 'queued'
        return {
          status: 202,
          data: importAt('queued', null, { confirmed_at: '2026-12-09T09:00:00.000000Z' }),
        }
      }
      if (request.path.startsWith(`${IMPORT}/rows`)) {
        return rowsPage(REVIEW_ROWS)
      }
      if (stage === 'queued') {
        stage = 'completed'
        return {
          data: importAt('processing', null, { confirmed_at: '2026-12-09T09:00:00.000000Z' }),
        }
      }
      return {
        data:
          stage === 'review'
            ? importAt('review', reviewSummary())
            : importAt(
                'completed',
                { rows: 3, created: 2, updated: 0, new_parts: 0, rejected: 1, warnings: 1 },
                {
                  confirmed_at: '2026-12-09T09:00:00.000000Z',
                  row_errors: [{ row: 5, number: 'BAD-1', reason: 'السعر غير صحيح.' }],
                  row_warnings: [{ row: 2, number: 'KEEP-1', warning: 'الاسم يختلف عن الكتالوج.' }],
                },
              ),
      }
    })

    await buttonWith(wrapper, 'تأكيد واضافة').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('جارٍ إضافة القطع من الملف')
    vi.advanceTimersByTime(3_000)
    await flushPromises()
    vi.advanceTimersByTime(3_000)
    await flushPromises()

    expect(paths(requests)).toEqual([
      `GET ${IMPORT}`,
      `GET ${IMPORT}/rows?page=1`,
      `POST ${IMPORT}/confirm`,
      `GET ${IMPORT}`,
      `GET ${IMPORT}`,
    ])
    const text = wrapper.text()
    expect(text).toContain('قمت بإضافة 2 قطعة')
    expect(text).not.toContain('قمت بإضافة 3 قطعة')
    expect(text).toContain('صفوف لم تُضف: 1')
    expect(text).toContain('الصفوف التي لم تُضف')
    expect(text).toContain('BAD-1')
    expect(text).toContain('السعر غير صحيح.')
    expect(text).toContain('الاسم يختلف عن الكتالوج.')
    // With refused rows the page stays on the result.
    expect(wrapper.getComponent(ProductsSuccessModal).props('open')).toBe(false)
    expect(backLinks(wrapper)).toContain('العودة إلى قطع الغيار')

    vi.advanceTimersByTime(10_000)
    await flushPromises()
    expect(requests).toHaveLength(5)
  })

  it('announces a clean apply, with the new parts the admin reviews, then goes back', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let confirmed = false
    const { wrapper, router } = await mountReview((request) => {
      if (request.method === 'POST') {
        confirmed = true
        return {
          status: 202,
          data: importAt('queued', null, { confirmed_at: '2026-12-09T09:00:00.000000Z' }),
        }
      }
      if (request.path.startsWith(`${IMPORT}/rows`)) {
        return rowsPage([row(2, { action: 'new_part' }), row(3, { action: 'update' })])
      }
      return {
        data: confirmed
          ? importAt(
              'completed',
              { rows: 2, created: 1, updated: 1, new_parts: 1, rejected: 0, warnings: 0 },
              { confirmed_at: '2026-12-09T09:00:00.000000Z' },
            )
          : importAt('review', reviewSummary({ rows: 2, valid: 2, invalid: 0 })),
      }
    })

    await buttonWith(wrapper, 'تأكيد واضافة').trigger('click')
    await flushPromises()
    vi.advanceTimersByTime(3_000)
    await flushPromises()

    const modal = wrapper.getComponent(ProductsSuccessModal)
    expect(modal.props()).toMatchObject({
      open: true,
      message: 'تم الاضافة بنجاح',
      description: 'قطع جديدة بانتظار مراجعة الإدارة: 1',
      tone: 'review',
    })
    expect(wrapper.text()).toContain('قمت بإضافة 2 قطعة')

    vi.advanceTimersByTime(2_600)
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('dashboard-products')
  })

  it('discards the file once the supplier says so, then goes back', async () => {
    const { wrapper, requests, router } = await mountReview((request) => {
      if (request.method === 'DELETE') {
        return {
          message: 'تم إلغاء الملف ولم يُطبَّق منه شيء.',
          data: importAt('discarded', reviewSummary(), { expires_at: null }),
        }
      }
      if (request.path.startsWith(`${IMPORT}/rows`)) {
        return rowsPage(REVIEW_ROWS)
      }
      return { data: importAt('review', reviewSummary()) }
    })

    await buttonWith(wrapper, 'إلغاء الملف').trigger('click')
    expect(wrapper.text()).toContain('هل تريد إلغاء الملف؟')
    await buttonWith(wrapper, 'لا').trigger('click')
    expect(paths(requests)).not.toContain(`DELETE ${IMPORT}`)

    await buttonWith(wrapper, 'إلغاء الملف').trigger('click')
    await buttonWith(wrapper, 'نعم').trigger('click')
    await flushPromises()

    expect(paths(requests).at(-1)).toBe(`DELETE ${IMPORT}`)
    expect(wrapper.text()).toContain('أُلغي هذا الملف ولم يُضف منه شيء')
    const modal = wrapper.getComponent(ProductsSuccessModal)
    expect(modal.props()).toMatchObject({ open: true, message: 'تم إلغاء الملف', tone: 'success' })

    modal.vm.$emit('update:open', false)
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('dashboard-products')
  })

  it('says the review is over when the API no longer lists the rows of a file in review', async () => {
    const { wrapper, requests } = await mountReview((request) =>
      request.path.startsWith(`${IMPORT}/rows`)
        ? {
            status: 409,
            message: 'هذا الملف لم يعد بانتظار مراجعتك.',
            data: { code: 'not_in_review' },
          }
        : { data: importAt('review', reviewSummary()) },
    )

    expect(paths(requests)).toEqual([`GET ${IMPORT}`, `GET ${IMPORT}/rows?page=1`, `GET ${IMPORT}`])
    expect(wrapper.get('[role="alert"]').text()).toContain('انتهت مدة مراجعة هذا الملف')
    expect(wrapper.findAll('button').some((button) => button.text() === 'تأكيد واضافة')).toBe(false)
    expect(backLinks(wrapper)).toContain('العودة إلى قطع الغيار')
  })

  it("shows the API's reason when nothing is left to apply", async () => {
    const { wrapper } = await mountReview((request) => {
      if (request.method === 'POST') {
        return {
          status: 422,
          message: 'لم يبقَ في الملف أي صف سليم لتطبيقه.',
          data: { code: 'nothing_to_apply' },
        }
      }
      if (request.path.startsWith(`${IMPORT}/rows`)) {
        return rowsPage([row(2)])
      }
      return { data: importAt('review', reviewSummary({ valid: 1, invalid: 0 })) }
    })

    await buttonWith(wrapper, 'تأكيد واضافة').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('لم يبقَ في الملف أي صف سليم لتطبيقه.')
  })

  it('cannot confirm a review with no valid row left', async () => {
    const { wrapper } = await mountReview((request) =>
      request.path.startsWith(`${IMPORT}/rows`)
        ? rowsPage([REVIEW_ROWS[0]!])
        : { data: importAt('review', reviewSummary({ valid: 0, invalid: 1, removed: 4 })) },
    )

    expect(wrapper.text()).toContain('الصفوف الجاهزة للإضافة: 0')
    expect(buttonWith(wrapper, 'تأكيد واضافة').attributes('disabled')).toBeDefined()
  })

  it('says why a file was not read at all', async () => {
    const { wrapper } = await mountReview(() => ({
      data: importAt('failed', { failure: 'الملف بالقالب القديم؛ نزّل القالب الجديد.' }),
    }))

    expect(wrapper.text()).toContain('الملف بالقالب القديم؛ نزّل القالب الجديد.')
    expect(wrapper.findAll('button').some((button) => button.text() === 'تأكيد واضافة')).toBe(false)
  })
})
