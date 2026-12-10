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

  it('centres the title and the subtitle, as the trader and supplier designs do', async () => {
    await mountDialog(vi.fn<(code: string) => Promise<void>>())

    const title = document.body.querySelector('[role="dialog"] h2')!
    const subtitle = document.body.querySelector('[role="dialog"] form > p')!
    expect(title.textContent?.trim()).toBe('ادخال كود OTP')
    // Even padding on both sides: the close button's space would push the title off-centre.
    expect([...title.classList]).toEqual(expect.arrayContaining(['text-center', 'px-10']))
    expect(subtitle.classList).toContain('text-center')
  })

  it('counts down to the time the server takes another code', async () => {
    const resend = vi.fn<() => Promise<void>>().mockResolvedValue()
    mount(OtpDialog, {
      props: {
        open: true,
        resend,
        resendAt: new Date(Date.now() + 42_000).toISOString(),
      },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    await flushPromises()

    const link = [...document.body.querySelectorAll('button[type="button"]')].find((button) =>
      button.textContent?.includes('إعادة الإرسال'),
    ) as HTMLButtonElement
    expect(link.textContent?.trim()).toBe('إعادة الإرسال بعد 42 ثانية')
    expect(link.disabled).toBe(true)
    link.click()
    expect(resend).not.toHaveBeenCalled()
  })
})
