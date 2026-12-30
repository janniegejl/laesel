import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AppButton from '../../src/components/atoms/AppButton.vue'
import AppChip from '../../src/components/atoms/AppChip.vue'
import CornerRibbon from '../../src/components/atoms/CornerRibbon.vue'
import IconButton from '../../src/components/atoms/IconButton.vue'
import OptionToggle from '../../src/components/atoms/OptionToggle.vue'
import RoundButton from '../../src/components/atoms/RoundButton.vue'
import SelectField from '../../src/components/atoms/SelectField.vue'
import StarRating from '../../src/components/atoms/StarRating.vue'
import TextField from '../../src/components/atoms/TextField.vue'

describe('TextField', () => {
  it('ties the label and the error to the field', async () => {
    const field = mount(TextField, { props: { label: 'Titel', modelValue: '' } })
    const input = field.get('input')
    expect(field.get('label').attributes('for')).toBe(input.attributes('id'))
    expect(input.attributes('aria-invalid')).toBeUndefined()
    expect(input.attributes('aria-describedby')).toBeUndefined()

    await field.setProps({ error: 'Bogen skal have en titel.' })
    const error = field.get(`[id="${input.attributes('aria-describedby') ?? ''}"]`)
    expect(error.text()).toBe('Bogen skal have en titel.')
    expect(input.attributes('aria-invalid')).toBe('true')
  })

  it('keeps what the page itself ties to the field, together with the error', async () => {
    const field = mount(TextField, {
      props: { label: 'Titel', modelValue: '' },
      attrs: { 'aria-describedby': 'hint' },
    })
    expect(field.get('input').attributes('aria-describedby')).toBe('hint')
    await field.setProps({ error: 'Bogen skal have en titel.' })
    expect(field.get('input').attributes('aria-describedby')).toBe(
      `hint ${field.get('[role="alert"]').attributes('id') ?? ''}`,
    )
    const withoutHint: Record<string, undefined> = { 'aria-describedby': undefined }
    await field.setProps(withoutHint)
    expect(field.get('input').attributes('aria-describedby')).toBe(field.get('[role="alert"]').attributes('id'))
  })

  it('gives a number back as the text in the field, and settings to the field itself', async () => {
    const field = mount(TextField, {
      props: { label: 'Antal sider', modelValue: '', type: 'number' },
      attrs: { inputmode: 'numeric' },
    })
    await field.get('input').setValue('320')
    expect(field.emitted('update:modelValue')).toEqual([['320']])
    expect(field.get('input').attributes('inputmode')).toBe('numeric')
  })

  it('can have several lines', async () => {
    const field = mount(TextField, { props: { label: 'Anmeldelse', modelValue: 'God', multiline: true } })
    const area = field.get('textarea')
    expect(area.element.value).toBe('God')
    await area.setValue('God\nbog')
    expect(field.emitted('update:modelValue')).toEqual([['God\nbog']])
  })
})

describe('SelectField', () => {
  it('ties the label and the error to the field and gives the chosen value back', async () => {
    const options = [
      { value: 'reading', label: 'Læser nu' },
      { value: 'read', label: 'Læst' },
    ]
    const field = mount(SelectField, {
      props: { label: 'Status', modelValue: 'reading', options },
      attrs: { 'aria-describedby': 'hint' },
    })
    const select = field.get('select')
    expect(field.get('label').attributes('for')).toBe(select.attributes('id'))
    expect(select.attributes('aria-invalid')).toBeUndefined()
    expect(select.attributes('aria-describedby')).toBe('hint')

    await field.setProps({ error: 'Vælg.' })
    expect(select.attributes('aria-invalid')).toBe('true')
    const error = field.get('[role="alert"]')
    expect(error.text()).toBe('Vælg.')
    expect(select.attributes('aria-describedby')).toBe(`hint ${error.attributes('id') ?? ''}`)

    await select.setValue('read')
    expect(field.emitted('update:modelValue')).toEqual([['read']])
  })
})

describe('buttons', () => {
  it.each([
    ['AppButton', () => mount(AppButton, { props: { variant: 'primary' } })],
    ['IconButton', () => mount(IconButton, { props: { label: 'Slet bogen' } })],
    ['RoundButton', () => mount(RoundButton, { props: { label: 'Tilbage' } })],
    ['AppChip', () => mount(AppChip, { props: { label: 'Læst' } })],
  ])('%s can be clicked, but not when it is disabled', async (_, show) => {
    const button = show()
    button.get('button').element.click()
    expect(button.emitted('click')).toHaveLength(1)
    await button.setProps({ disabled: true })
    button.get('button').element.click()
    expect(button.emitted('click')).toHaveLength(1)
  })

  it('are only read aloud as on or off when they are', () => {
    const pressedState = (pressed?: boolean) =>
      mount(IconButton, { props: { label: 'Favorit', pressed } })
        .get('button')
        .attributes('aria-pressed')
    expect([pressedState(), pressedState(false), pressedState(true)]).toEqual([undefined, 'false', 'true'])
    const selectedState = (selected?: boolean) =>
      mount(AppChip, { props: { label: 'Hent', selected } })
        .get('button')
        .attributes('aria-pressed')
    expect([selectedState(), selectedState(false), selectedState(true)]).toEqual([undefined, 'false', 'true'])
  })

  it('only send a form when they are asked to', () => {
    const type = (props: { type?: 'submit' }) =>
      mount(AppButton, { props: { variant: 'primary', ...props } })
        .get('button')
        .attributes('type')
    expect([type({}), type({ type: 'submit' })]).toEqual(['button', 'submit'])
  })

  it('with only an icon are read aloud by their label, also when the tooltip says something else', () => {
    const button = mount(IconButton, { props: { label: 'Favorit: Den lange rejse', tooltip: 'Fjern hjertet' } })
    expect(button.get('button').attributes('aria-label')).toBe('Favorit: Den lange rejse')
    expect(button.get('button').attributes('title')).toBe('Fjern hjertet')
  })

  it('show how many a filter finds, also none', () => {
    const text = (count?: number) => mount(AppChip, { props: { label: 'Læst', count } }).text()
    expect([text(1832), text(0), text()]).toEqual(['Læst · 1.832', 'Læst · 0', 'Læst'])
  })
})

describe('OptionToggle', () => {
  it('turns on and off through a real checkbox', async () => {
    const toggle = mount(OptionToggle, {
      props: { label: 'Favorit', modelValue: false },
      // A checkbox only reports a change when it is on the page.
      attachTo: document.body,
    })
    toggle.get('input').element.click()
    expect(toggle.emitted('update:modelValue')).toEqual([[true]])
    await toggle.setProps({ modelValue: true })
    toggle.get('input').element.click()
    expect(toggle.emitted('update:modelValue')).toEqual([[true], [false]])
  })
})

describe('StarRating', () => {
  // The browser itself moves between radio buttons with the arrow keys when they share a name.
  it('is one group of radio buttons, where no rating can be chosen too', async () => {
    const rating = mount(StarRating, { props: { label: 'Vurdering', modelValue: 3 } })
    expect(rating.get('fieldset > legend').text()).toBe('Vurdering')
    const buttons = rating.findAll<HTMLInputElement>('input[type="radio"]')
    expect(new Set(buttons.map((button) => button.element.name)).size).toBe(1)
    expect(buttons.map((button) => button.element.checked)).toEqual([false, false, true, false, false, false])
    await buttons[4]?.setValue()
    await buttons[5]?.setValue()
    expect(rating.emitted('update:modelValue')).toEqual([[5], [0]])
  })

  it('says what the last button does: takes the stars away, or that there are none', async () => {
    const rating = mount(StarRating, { props: { label: 'Vurdering', modelValue: 3 } })
    expect(rating.get('.none').text()).toBe('Fjern stjerner')
    await rating.setProps({ modelValue: 0 })
    expect(rating.get('.none').text()).toBe('Ingen endnu')
  })

  it('does not share its group with another rating on the page', () => {
    const page = mount({
      components: { StarRating },
      template: '<StarRating label="a" :model-value="1" /><StarRating label="b" :model-value="2" />',
    })
    const names = page.findAll<HTMLInputElement>('input').map((button) => button.element.name)
    expect(new Set(names).size).toBe(2)
  })

  it('is read aloud and cannot be changed when it is read-only', async () => {
    const rating = mount(StarRating, { props: { label: 'Vurdering', modelValue: 4, readonly: true } })
    expect(rating.get('[role="img"]').attributes('aria-label')).toBe('Vurdering: 4 af 5 stjerner')
    expect(rating.find('input').exists()).toBe(false)
    await rating.setProps({ modelValue: 0 })
    expect(rating.find('[role="img"]').exists()).toBe(false)
  })
})

describe('CornerRibbon', () => {
  it('is only a button when a click does something', async () => {
    const ribbon = mount(CornerRibbon, { props: { kind: 'club', label: 'Bogklub' } })
    expect(ribbon.find('button').exists()).toBe(false)
    await ribbon.setProps({ actionLabel: 'Vis alle bogklub-bøger' })
    expect(ribbon.get('button').attributes('aria-label')).toBe('Bogklub. Vis alle bogklub-bøger')
    await ribbon.get('button').trigger('click')
    expect(ribbon.emitted('click')).toHaveLength(1)
  })
})
