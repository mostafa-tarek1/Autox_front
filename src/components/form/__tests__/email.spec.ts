import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, ref } from 'vue'

import { ibanInput } from '@/components/account/validators'
import { emailCharacters, isValidEmail } from '@/components/form/email'
import TextField from '@/components/form/TextField.vue'

function mountField(attributes: string) {
  const value = ref('')
  const wrapper = mount(
    defineComponent({
      components: { TextField },
      setup: () => ({ value, ibanInput }),
      template: `<TextField v-model="value" label="حقل" ${attributes} />`,
    }),
    { attachTo: document.body },
  )
  return { value, wrapper, input: wrapper.get<HTMLInputElement>('input') }
}

describe('email addresses', () => {
  it('accepts Latin addresses with a full domain', () => {
    const valid = [
      'username@gmail.com',
      ' Name.Last+tag@mail.example.com.sa ',
      "o'neil_1@ex-ample.co",
    ]
    expect(valid.filter((address) => !isValidEmail(address))).toEqual([])
  })

  it('refuses Arabic letters and broken addresses', () => {
    const invalid = [
      '',
      'محمد@gmail.com',
      'user@مثال.com',
      'user@gmail.كوم',
      'user@gmail',
      'user@gmail.c',
      'user..name@gmail.com',
      '.user@gmail.com',
      'user@-gmail.com',
      'user@gmail..com',
      'us er@gmail.com',
      'user@@gmail.com',
    ]
    expect(invalid.filter((address) => isValidEmail(address))).toEqual([])
  })

  it('keeps the Latin characters typed, and turns Arabic digits into Latin ones', () => {
    expect(emailCharacters('محمدuser٢٠@gmail.com ')).toBe('user20@gmail.com')
  })
})

describe('fields that drop what they cannot take', () => {
  it('never shows an Arabic letter in an email field', async () => {
    const { value, wrapper, input } = mountField('type="email"')

    await input.setValue('userم')
    expect(value.value).toBe('user')
    expect(input.element.value).toBe('user')

    await input.setValue('user@مثالgmail.com')
    expect(value.value).toBe('user@gmail.com')
    expect(input.element.value).toBe('user@gmail.com')
    // Not an `email` box: the browser would hand back an Arabic domain as `xn--…`.
    expect(input.attributes('type')).toBe('text')
    expect(input.attributes('inputmode')).toBe('email')
    wrapper.unmount()
  })

  it('groups an IBAN and keeps the cursor where the person types', async () => {
    const { value, wrapper, input } = mountField(':clean="ibanInput"')

    await input.setValue('sa0380ب')
    expect(value.value).toBe('SA03 80')
    expect(input.element.value).toBe('SA03 80')

    // An Arabic letter typed after «SA03»: dropped, with the cursor still there.
    input.element.value = 'SA03ب 80'
    input.element.setSelectionRange(5, 5)
    await input.trigger('input')
    expect(input.element.value).toBe('SA03 80')
    expect(input.element.selectionStart).toBe(4)
    wrapper.unmount()
  })
})
