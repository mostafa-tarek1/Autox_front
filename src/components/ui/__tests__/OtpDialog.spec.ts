import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import OtpDialog from '@/components/ui/OtpDialog.vue'
import { ApiError } from '@/services/api/client'
import { i18n } from '@/plugins/i18n'

afterEach(() => {
  document.body.innerHTML = ''
})

async function mountDialog(verify: (code: string) => Promise<void>) {
  const wrapper = mount(OtpDialog, {
    props: { open: true, verify },
    global: { plugins: [i18n] },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

function boxes(): HTMLInputElement[] {
  return [...document.body.querySelectorAll<HTMLInputElement>('input')]
}

async function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

describe('OTP dialog', () => {
  it('checks the code as soon as the last digit is typed, without «تأكيد»', async () => {
    const verify = vi.fn<(code: string) => Promise<void>>().mockResolvedValue()
    const wrapper = await mountDialog(verify)

    await type(boxes()[0]!, '4821')

    expect(verify).toHaveBeenCalledExactlyOnceWith('4821')
    expect(wrapper.emitted('confirmed')).toHaveLength(1)
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
  })

  it('stays open on a refused code and checks it again only once retyped', async () => {
    const verify = vi
      .fn<(code: string) => Promise<void>>()
      .mockRejectedValue(new ApiError(400, 'رمز التحقق غير صحيح أو منتهي الصلاحية'))
    const wrapper = await mountDialog(verify)

    await type(boxes()[0]!, '0000')
    expect(document.body.textContent).toContain('رمز التحقق غير صحيح أو منتهي الصلاحية')

    await type(boxes()[3]!, '')
    expect(verify).toHaveBeenCalledOnce()

    await type(boxes()[3]!, '1')
    expect(verify).toHaveBeenLastCalledWith('0001')
    expect(verify).toHaveBeenCalledTimes(2)
    expect(wrapper.emitted('confirmed')).toBeUndefined()
  })
})
