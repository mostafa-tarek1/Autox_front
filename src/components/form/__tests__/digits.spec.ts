import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, ref } from 'vue'

import { onlyDigits } from '@/components/form/digits'
import TextField from '@/components/form/TextField.vue'

describe('digits-only fields', () => {
  it('keeps digits, turns Arabic and Persian ones into Latin, and cuts at the limit', () => {
    expect(onlyDigits('7123-654 789#ab')).toBe('7123654789')
    expect(onlyDigits('٧١٢٣٦٥٤٧٨٩')).toBe('7123654789')
    expect(onlyDigits('۳۰۰')).toBe('300')
    expect(onlyDigits('3000000000000031234', 15)).toBe('300000000000003')
    expect(onlyDigits('abc')).toBe('')
  })

  it('shows in the box only what it keeps, even when a letter changes nothing', async () => {
    const value = ref('')
    const wrapper = mount(
      defineComponent({
        components: { TextField },
        setup: () => ({ value }),
        template: '<TextField v-model="value" label="الرقم الضريبي" :digits="15" />',
      }),
    )
    const input = wrapper.get<HTMLInputElement>('input')

    await input.setValue('31a')
    expect(value.value).toBe('31')
    expect(input.element.value).toBe('31')

    // The value stays «31»: the box must still drop the letter.
    await input.setValue('31x')
    expect(value.value).toBe('31')
    expect(input.element.value).toBe('31')

    await input.setValue('31٢')
    expect(input.element.value).toBe('312')
    expect(input.attributes('inputmode')).toBe('numeric')
  })
})
