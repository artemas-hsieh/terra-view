import { element } from '../design-system/dom'
import type { LessonManifest } from '../lesson-contract'

export function createStepGuide(
  steps: LessonManifest['quickStart'],
  targetFor: (step: LessonManifest['quickStart'][number]) => HTMLElement,
  reset: () => void,
  helpOpen: () => boolean,
  helpButton: HTMLButtonElement,
) {
  const start = element('button', 'button primary guide-start', '開始逐步引導')
  start.type = 'button'
  start.disabled = true

  const layer = element('div', 'step-guide')
  layer.hidden = true
  const spotlight = element('div', 'step-spotlight')
  spotlight.setAttribute('aria-hidden', 'true')
  const card = element('section', 'step-card')
  card.setAttribute('aria-label', '逐步引導')
  const announcement = element('div')
  announcement.id = 'step-guide-instructions'
  announcement.setAttribute('role', 'status')
  const counter = element('p', 'step-count')
  const action = element('p', 'step-action')
  const observe = element('p', 'step-observe')
  announcement.append(counter, action, observe)
  const skip = element('button', 'step-skip', '跳過引導')
  skip.type = 'button'
  card.append(announcement, skip)
  layer.append(spotlight, card)

  let index = 0
  let target: HTMLElement | undefined
  let control: HTMLElement | null = null
  const margin = 8
  const gap = 12

  function position() {
    if (!target) return
    const rect = target.getBoundingClientRect()
    const width = document.documentElement.clientWidth
    const height = window.innerHeight
    const x = Math.round(rect.left - 4)
    const y = Math.round(rect.top - 4)
    const w = Math.round(rect.width + 8)
    const h = Math.round(rect.height + 8)
    const centerX = x + w / 2
    const centerY = y + h / 2
    const cardWidth = card.offsetWidth
    const cardHeight = card.offsetHeight
    const constrain = (value: number, max: number) => Math.max(margin, Math.min(max - margin, value))
    const horizontal = constrain(centerX - cardWidth / 2, width - cardWidth)
    if (steps[index].guide?.target === 'scene') {
      spotlight.style.cssText = `left:${rect.left + 4}px;top:${rect.top + 4}px;width:${rect.width - 8}px;height:${rect.height - 8}px`
      card.dataset.side = 'scene'
      const compact = width <= 860 || height <= 620
      const top = compact ? height - cardHeight - 8 : rect.top + height * .1
      card.style.cssText = `left:${compact ? horizontal : 20}px;top:${constrain(top, height - cardHeight)}px`
      return
    }
    spotlight.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`
    const vertical = constrain(centerY - cardHeight / 2, height - cardHeight)
    let side: 'left' | 'right' | 'top' | 'bottom'
    let left: number
    let top: number
    const fitsBelow = y + h + gap + cardHeight + margin <= height
    const fitsAbove = y >= cardHeight + gap + margin
    const preferSide = !(fitsAbove || fitsBelow)
    if (preferSide && x >= cardWidth + gap + margin) {
      side = 'left'
      left = x - cardWidth - gap
      top = vertical
    } else if (preferSide && x + w + cardWidth + gap + margin <= width) {
      side = 'right'
      left = x + w + gap
      top = vertical
    } else {
      side = fitsBelow || !fitsAbove && centerY < height / 2 ? 'bottom' : 'top'
      left = horizontal
      top = constrain(side === 'bottom' ? y + h + gap : y - cardHeight - gap, height - cardHeight)
    }
    card.dataset.side = side
    const arrow = (side === 'top' || side === 'bottom')
      ? constrain(centerX - left, cardWidth) : constrain(centerY - top, cardHeight)
    card.style.cssText = `left:${left}px;top:${top}px;--arrow:${arrow}px`
  }

  const resize = new ResizeObserver(position)

  function removeDescription() {
    if (!control) return
    const ids = (control.getAttribute('aria-describedby') ?? '').split(/\s+/)
      .filter(id => id && id !== announcement.id)
    if (ids.length) control.setAttribute('aria-describedby', ids.join(' '))
    else control.removeAttribute('aria-describedby')
  }

  function close(restoreFocus = false) {
    removeDescription()
    const previous = control
    control = null
    target = undefined
    layer.hidden = true
    resize.disconnect()
    window.removeEventListener('resize', position)
    window.removeEventListener('scroll', position, true)
    document.removeEventListener('keydown', dismiss)
    if (restoreFocus && (!previous || previous.tabIndex < 0 || previous.matches(':disabled, [hidden]'))) helpButton.focus()
    else if (restoreFocus) previous?.focus()
  }

  function dismiss(event: KeyboardEvent) {
    if (event.key !== 'Escape' || helpOpen() || (event.target instanceof Element && event.target.closest('dialog[open]'))) return
    event.preventDefault()
    close(true)
  }

  function showStep() {
    const step = steps[index]
    if (!step) {
      close(document.activeElement === document.body)
      return
    }
    target = targetFor(step)
    layer.hidden = false
    counter.textContent = `第 ${index + 1}／${steps.length} 步`
    action.textContent = step.action
    observe.textContent = step.observe
    resize.disconnect()
    resize.observe(target)
    resize.observe(card)
    removeDescription()
    const focusable = 'button:enabled:not([hidden]), input:enabled, select:enabled, [tabindex="0"]:not([hidden])'
    control = target.matches(focusable) ? target
      : target.querySelector<HTMLElement>('input[type="radio"]:checked:enabled')
      ?? target.querySelector<HTMLElement>(focusable)
    if (control) {
      const describedBy = control.getAttribute('aria-describedby')
      control.setAttribute('aria-describedby', describedBy ? `${describedBy} ${announcement.id}` : announcement.id)
      control.focus({ preventScroll: true })
    }
    const bounds = target.getBoundingClientRect()
    if (target.closest('.control-panel')) {
      target.scrollIntoView({ block: 'nearest' })
    } else if (bounds.top < margin || bounds.bottom > window.innerHeight - margin) {
      target.scrollIntoView({ block: 'center' })
    }
    position()
  }

  start.onclick = () => {
    reset()
    if (start.disabled) return
    index = 0
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    document.addEventListener('keydown', dismiss)
    showStep()
  }
  skip.onclick = () => close(true)

  return {
    layer, start, close,
    advance(event: string) {
      if (!target) return
      if (steps[index]?.guide?.event === event) {
        index++
        showStep()
      } else if (event === 'reset') {
        index = 0
        showStep()
      }
    },
  }
}
