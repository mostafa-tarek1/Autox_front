import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import ExcelUploadModal from '@/components/dashboard/products/ExcelUploadModal.vue'
import { i18n } from '@/plugins/i18n'

async function mountModal() {
  const wrapper = mount(ExcelUploadModal, {
    props: { open: false },
    global: { plugins: [i18n], stubs: { teleport: true } },
  })
  await wrapper.setProps({ open: true })
  await nextTick()
  return wrapper
}

async function pick(wrapper: Awaited<ReturnType<typeof mountModal>>, name: string) {
  const input = wrapper.get('input[type="file"]')
  Object.defineProperty(input.element, 'files', {
    value: [new File(['number'], name)],
    configurable: true,
  })
  await input.trigger('change')
}

describe('«رفع ملف EXCEL»', () => {
  it('takes an .xlsx, .xls or .csv file (025 §12)', async () => {
    const wrapper = await mountModal()
    expect(wrapper.get('input[type="file"]').attributes('accept')).toBe('.xlsx,.xls,.csv')

    for (const name of ['stock.xlsx', 'OLD.XLS', 'stock.csv']) {
      await pick(wrapper, name)
      await wrapper.get('form').trigger('submit')
    }

    expect(wrapper.emitted<[File]>('upload')!.map(([file]) => file.name)).toEqual([
      'stock.xlsx',
      'OLD.XLS',
      'stock.csv',
    ])
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('refuses any other file before uploading it', async () => {
    const wrapper = await mountModal()

    await pick(wrapper, 'stock.pdf')
    expect(wrapper.get('[role="alert"]').text()).toBe('يرجى اختيار ملف Excel أو CSV')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('upload')).toBeUndefined()
    wrapper.unmount()
  })
})
