import { controlGroup, element } from '../design-system/dom'
import { coordinateLimits, type Control, type ControlDisplay, type Coordinates } from '../lesson-contract'

export function createCoordinateControl(
  control: Extract<Control, { type: 'coordinates' }>,
  send: (value: Coordinates) => void,
) {
  const form = element('form', 'coordinate-form')
  form.noValidate = true
  const group = controlGroup(control.label)
  const fields = element('div', 'coordinate-fields')
  const status = element('p', 'coordinate-status')
  status.setAttribute('role', 'status')
  group.append(fields, status)
  form.append(group)

  function field(key: keyof Coordinates, label: string, directions: string) {
    const max = coordinateLimits[key]
    const range = `−${max}° 至 ${max}°`
    const input = element('input')
    input.type = 'number'
    input.id = `control-${control.id}-${key}`
    input.required = true
    input.min = String(-max)
    input.max = String(max)
    input.step = 'any'
    const caption = element('label', '', `${label}（°）`)
    caption.htmlFor = input.id
    const help = element('p', 'coordinate-help')
    help.append(range, document.createElement('br'), directions)
    help.id = `${input.id}-help`
    const error = element('p', 'coordinate-error')
    error.id = `${input.id}-error`
    input.setAttribute('aria-describedby', `${help.id} ${error.id}`)
    const row = element('div', 'coordinate-field')
    row.append(caption, input, help, error)
    fields.append(row)
    const showError = (message: string) => {
      if (message) input.setAttribute('aria-invalid', 'true')
      else input.removeAttribute('aria-invalid')
      error.textContent = message
    }
    input.oninput = () => {
      showError('')
      status.textContent = ''
    }
    return {
      input,
      fill(value: number) {
        input.valueAsNumber = value
        showError('')
      },
      validate() {
        const valid = input.validity.valid && Number.isFinite(input.valueAsNumber)
        showError(valid ? '' : `請輸入 ${range} 之間的${label}。`)
        return valid
      },
    }
  }

  const latitude = field('latitude', '緯度', '北正南負')
  const longitude = field('longitude', '經度', '東正西負')
  let applied = control.default
  let restoreFocus: HTMLElement | undefined

  function commit(focusInvalid = true) {
    if (group.disabled) return false
    const validLatitude = latitude.validate()
    const validLongitude = longitude.validate()
    if (!validLatitude || !validLongitude) {
      if (focusInvalid) (validLatitude ? longitude : latitude).input.focus()
      return false
    }
    const next = { latitude: latitude.input.valueAsNumber, longitude: longitude.input.valueAsNumber }
    if (next.latitude !== applied.latitude || next.longitude !== applied.longitude) {
      applied = next
      send(next)
    }
    return true
  }
  form.onkeydown = event => {
    if (event.key !== 'Enter' || event.isComposing) return
    event.preventDefault()
    commit()
  }
  form.addEventListener('focusout', event => {
    if (!(event.relatedTarget instanceof Node) || !form.contains(event.relatedTarget)) commit(false)
  })

  function update(state: ControlDisplay) {
    if (typeof state.value === 'object') {
      applied = state.value
      latitude.fill(state.value.latitude)
      longitude.fill(state.value.longitude)
    }
    if (state.disabled !== undefined && group.disabled !== state.disabled) {
      const active = document.activeElement
      if (state.disabled && active instanceof HTMLElement && group.contains(active)) restoreFocus = active
      group.disabled = state.disabled
      if (!state.disabled) {
        if (active === document.body) restoreFocus?.focus({ preventScroll: true })
        restoreFocus = undefined
      }
    }
    if (state.status !== undefined && status.textContent !== state.status) status.textContent = state.status
  }

  update({ value: control.default })
  return { form, update, commit }
}
