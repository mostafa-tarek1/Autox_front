import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'

import { useFakeApi } from '@/__tests__/support/fakeApi'
import { useTraderNotifications } from '@/composables/useTraderNotifications'
import { i18n } from '@/plugins/i18n'
import {
  notificationKind,
  toNotificationItem,
  type ApiNotification,
} from '@/services/api/notifications'

function notification(id: number, event: string, read = false): ApiNotification {
  return {
    id,
    title: 'وصل أول عرض',
    body: 'وصل أول عرض سعر لطلبك رقم Q7.',
    type: 'system',
    type_label: 'النظام',
    data: { event },
    action_url: null,
    is_read: read,
    read_at: null,
    sent_at: '2026-12-01T06:39:00.000000Z',
    created_at: '2026-12-01T06:39:00.000000Z',
  }
}

function useBell() {
  let bell!: ReturnType<typeof useTraderNotifications>
  mount(
    defineComponent({
      setup() {
        bell = useTraderNotifications()
        return () => null
      },
    }),
    { global: { plugins: [i18n] } },
  )
  return bell
}

describe('notifications', () => {
  it('gives each event the design icon of what it is about', () => {
    expect(notificationKind('rfq_first_offer')).toBe('quoteOffer')
    expect(notificationKind('availability_answered')).toBe('availabilityConfirmed')
    expect(notificationKind('order_closed')).toBe('availabilityConfirmed')
    expect(notificationKind('return_accepted')).toBe('newOrder')
    expect(notificationKind('voucher_paid')).toBe('payout')
    expect(notificationKind('withdrawal_rejected')).toBe('payout')
    expect(notificationKind(undefined)).toBe('availabilityConfirmed')
  })

  it('shows the latest ten as the server words them, then reads them so the badge empties', async () => {
    const { requests } = useFakeApi((request) => {
      if (request.path === 'notifications/unread-count') {
        return { data: { unread_count: 67 } }
      }
      if (request.path.startsWith('notifications?')) {
        return {
          data: {
            notifications: [
              notification(41, 'rfq_first_offer'),
              notification(40, 'order_closed', true),
            ],
            meta: { current_page: 1, last_page: 7, total: 67 },
          },
        }
      }
      return { data: [] }
    })
    const bell = useBell()

    await bell.refreshCount()
    expect(bell.unread.value).toBe(67)

    await bell.load()
    await flushPromises()

    expect(requests.map((request) => [request.method, request.path])).toEqual([
      ['GET', 'notifications/unread-count'],
      ['GET', 'notifications?page=1&per_page=10'],
      ['POST', 'notifications/mark-all-read'],
    ])
    expect(bell.items.value[0]).toEqual({
      id: '41',
      kind: 'quoteOffer',
      title: 'وصل أول عرض',
      body: 'وصل أول عرض سعر لطلبك رقم Q7.',
      time: '01/12/2026 9:39 AM',
    })
    expect(bell.unread.value).toBe(0)
  })

  it("shows a withdrawal's amount and its reference or reason, from its data (spec 025 §2)", () => {
    const at = (value: string) => value
    const withData = (event: string, data: Record<string, string>): ApiNotification => ({
      ...notification(50, event),
      title: 'تم تنفيذ السحب',
      body: 'تم تحويل 1500.50 ريال إلى حسابك البنكي (الآيبان)، رقم طلب السحب K7M2Q9XA4B.',
      data: { event, ...data },
    })

    expect(
      toNotificationItem(
        withData('withdrawal_executed', { amount: '1500.50', reference: 'K7M2Q9XA4B' }),
        at,
        'supplier',
      ),
    ).toMatchObject({
      kind: 'payout',
      amount: 1500.5,
      note: { kind: 'reference', text: 'K7M2Q9XA4B' },
    })
    expect(
      toNotificationItem(
        withData('withdrawal_rejected', { amount: '150.00', reason: 'اسم المستفيد لا يطابق' }),
        at,
      ),
    ).toMatchObject({ amount: 150, note: { kind: 'reason', text: 'اسم المستفيد لا يطابق' } })
    // Held: no amount, so its text (which holds the reason) stays.
    const held = toNotificationItem(
      withData('supplier_withdrawals_held', { reason: 'مرتجع قيد المراجعة' }),
      at,
      'supplier',
    )
    expect(held.amount).toBeUndefined()
    expect(held.body).toContain('رقم طلب السحب')
    // A message sent before the amount was in its data keeps its text.
    expect(toNotificationItem(withData('withdrawal_executed', {}), at).amount).toBeUndefined()
  })

  it("shows a quote's first offer total in place of its text (spec 023 §22)", () => {
    const at = (value: string) => value
    const offer = (data: Record<string, string>): ApiNotification => ({
      ...notification(51, 'rfq_first_offer'),
      title: 'تم تقديم عرض سعر',
      body: 'وصل أول عرض سعر لطلبك رقم Q7 بإجمالي 115.00 ريال.',
      data: { event: 'rfq_first_offer', ...data },
    })

    const item = toNotificationItem(offer({ amount: '115.00' }), at)
    expect(item).toMatchObject({ kind: 'quoteOffer', amount: 115 })
    expect(item.note).toBeUndefined()
    // A message sent before the amount was in its data keeps its text.
    const older = toNotificationItem(offer({}), at)
    expect(older.amount).toBeUndefined()
    expect(older.body).toContain('Q7')
  })

  it('reads nothing when every one is already read', async () => {
    const { requests } = useFakeApi(() => ({
      data: {
        notifications: [notification(40, 'order_closed', true)],
        meta: { current_page: 1, last_page: 1, total: 1 },
      },
    }))
    const bell = useBell()

    await bell.load()

    expect(requests.map((request) => request.method)).toEqual(['GET'])
  })
})
