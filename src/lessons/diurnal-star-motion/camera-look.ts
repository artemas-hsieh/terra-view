const arrows: Record<string, readonly [number, number]> = {
  ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5],
}

type LookMode = 'space' | 'surface' | null

export function bindCameraLook(
  viewport: HTMLElement,
  turn: (bearing: number, elevation: number) => void,
  zoom: (degrees: number) => void,
) {
  const listeners = new AbortController()
  const { signal } = listeners
  let mode: LookMode = null
  let drag: { id: number; x: number; y: number } | undefined

  function endDrag() {
    if (!drag) return
    const { id } = drag
    drag = undefined
    viewport.classList.remove('star-dragging')
    if (viewport.hasPointerCapture(id)) viewport.releasePointerCapture(id)
  }

  viewport.addEventListener('pointerdown', event => {
    if (!mode || event.button !== 2) return
    event.preventDefault()
    if (mode === 'surface') viewport.focus({ preventScroll: true })
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
    viewport.setPointerCapture(event.pointerId)
    viewport.classList.add('star-dragging')
  }, { signal })
  viewport.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return
    if (!(event.buttons & 2)) {
      endDrag()
      return
    }
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    drag = { id: drag.id, x: event.clientX, y: event.clientY }
    turn(-dx * .2, dy * .2)
  }, { signal })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    viewport.addEventListener(type, event => { if (event.pointerId === drag?.id) endDrag() }, { signal })
  }
  viewport.addEventListener('contextmenu', event => {
    if (mode) event.preventDefault()
  }, { signal })
  viewport.addEventListener('wheel', event => {
    if (mode !== 'surface' || event.ctrlKey || event.metaKey || event.altKey) return
    const units = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? viewport.clientHeight : 1
    const x = event.deltaX * units
    const y = event.deltaY * units
    event.preventDefault()
    if (event.shiftKey) turn(x * .14, -y * .14)
    else if (y) zoom(y * .04)
    else turn(x * .14, 0)
  }, { passive: false, signal })
  viewport.addEventListener('keydown', event => {
    if (mode !== 'surface' || event.target !== viewport || event.ctrlKey || event.metaKey || event.altKey) return
    const movement = arrows[event.key]
    if (movement) {
      event.preventDefault()
      turn(...movement)
    } else if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault()
      zoom(event.key === '-' ? 4 : -4)
    }
  }, { signal })

  return {
    update(next: LookMode) {
      if (mode === next) return
      endDrag()
      mode = next
      const onSurface = mode === 'surface'
      viewport.tabIndex = onSurface ? 0 : -1
      viewport.classList.toggle('star-looking', onSurface)
      viewport.setAttribute('aria-label', onSurface ? '地表天空；方向鍵轉頭，加號或減號縮放' : '三維觀察畫面')
    },
    dispose() {
      endDrag()
      listeners.abort()
      viewport.classList.remove('star-looking')
    },
  }
}
