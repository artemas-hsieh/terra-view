import { controlGroup, element } from '../design-system/dom'
import type { Control, ControlDisplay, ControlValue } from '../lesson-contract'
import { createCoordinateControl } from './coordinate-control'

export function createControl(control: Control, send: (value: ControlValue) => void) {
  const id = `control-${control.id}`
  const node = element('div', `control control--${control.type}`)
  let update: (state: ControlDisplay) => void
  let commit: (() => boolean) | undefined

  if (control.type === 'button') {
    const button = element('button', 'button primary wide', control.label)
    button.id = id
    button.type = 'button'
    button.onclick = () => send(undefined)
    node.append(button)
    update = state => {
      if (state.label !== undefined && button.textContent !== state.label) button.textContent = state.label
      if (state.disabled !== undefined) button.disabled = state.disabled
    }
  } else if (control.type === 'coordinates') {
    const coordinate = createCoordinateControl(control, send)
    node.append(coordinate.form)
    update = coordinate.update
    commit = coordinate.commit
  } else if (control.type === 'select' && control.presentation === 'segments') {
    const group = controlGroup(control.label)
    const track = element('div', 'segment-track')
    const radios = control.options.map(option => {
      const label = element('label', 'segment-option')
      const input = element('input')
      input.type = 'radio'
      input.name = id
      input.value = option.value
      input.checked = option.value === control.default
      input.onchange = () => send(input.value)
      label.append(input, element('span', '', option.label))
      track.append(label)
      return input
    })
    group.append(track)
    node.append(group)
    update = state => {
      for (const input of radios) {
        if (typeof state.value === 'string') input.checked = input.value === state.value
      }
      if (state.disabled !== undefined) group.disabled = state.disabled
    }
  } else if (control.type === 'switch') {
    const label = element('label', 'control-label switch-label')
    const input = element('input')
    input.id = id
    input.type = 'checkbox'
    input.setAttribute('role', 'switch')
    input.checked = control.default
    input.onchange = () => send(input.checked)
    label.append(element('span', '', control.label), input)
    node.append(label)
    update = state => {
      if (typeof state.value === 'boolean') input.checked = state.value
      if (state.disabled !== undefined) input.disabled = state.disabled
    }
  } else {
    const heading = element('div', 'control-heading')
    const label = element('label', 'control-label', control.label)
    label.htmlFor = id
    heading.append(label)
    node.append(heading)

    if (control.type === 'select') {
      const select = element('select')
      select.id = id
      for (const option of control.options) {
        const item = element('option', '', option.label)
        item.value = option.value
        select.append(item)
      }
      select.value = control.default
      select.onchange = () => send(select.value)
      node.append(select)
      update = state => {
        if (typeof state.value === 'string') select.value = state.value
        if (state.disabled !== undefined) select.disabled = state.disabled
      }
    } else {
      const input = element('input')
      input.id = id
      const value = element('span', 'control-value')
      const scale = element('div', 'control-scale')
      scale.setAttribute('aria-hidden', 'true')
      scale.append(element('span', '', `${control.min} ${control.unit}`), element('span', '', `${control.max} ${control.unit}`))
      input.type = 'range'
      input.min = String(control.min)
      input.max = String(control.max)
      input.step = String(control.step)
      const display = (number: number) => {
        if (input.valueAsNumber !== number) input.valueAsNumber = number
        const reading = `${input.value} ${control.unit}`
        if (value.textContent === reading) return
        value.textContent = reading
        input.setAttribute('aria-valuetext', reading)
      }
      display(control.default)
      input.oninput = () => {
        display(input.valueAsNumber)
        send(input.valueAsNumber)
      }
      heading.append(value)
      node.append(input, scale)
      update = state => {
        if (typeof state.value === 'number') display(state.value)
        if (state.disabled !== undefined) input.disabled = state.disabled
      }
    }
  }
  return { node, update, commit }
}
