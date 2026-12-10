import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import SearchPanel from '@/components/catalog/SearchPanel.vue'
import { i18n } from '@/plugins/i18n'

function mountPanel() {
  return mount(SearchPanel, { props: { recent: [] }, global: { plugins: [i18n] } })
}

describe('SearchPanel', () => {
  it('searches the trimmed term', async () => {
    const panel = mountPanel()

    await panel.get('input[type="search"]').setValue('  04465-0K240 ')
    await panel.get('form').trigger('submit')

    expect(panel.emitted('search')).toEqual([['04465-0K240']])
  })

  it('searches an empty box as an empty term, to go back to browsing', async () => {
    const panel = mountPanel()

    await panel.get('input[type="search"]').setValue('   ')
    await panel.get('form').trigger('submit')

    expect(panel.emitted('search')).toEqual([['']])
  })
})
