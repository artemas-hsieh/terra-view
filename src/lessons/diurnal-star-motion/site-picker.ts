import { Raycaster, Sphere, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { radius, siteAt, siteLabel, type Site, type SkyState } from './model'

const directions: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
}

export function createSitePicker(
  viewport: HTMLElement, camera: PerspectiveCamera, visit: (site: Site) => void, redraw: () => void,
) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'star-picker'
  button.setAttribute('aria-label', '點選地球。鍵盤請用方向鍵移動選點，按 Enter 前往。')
  viewport.tabIndex = -1
  const reading = document.createElement('span')
  reading.className = 'star-pick-reading'
  reading.setAttribute('role', 'status')
  viewport.append(button, reading)
  const globe = new Sphere(new Vector3(), radius)
  const ray = new Raycaster()
  let hours = 0
  let cursor = new Vector2(.5, .5)
  let keyboard = false

  function hit(point: Vector2) {
    ray.setFromCamera(new Vector2(point.x * 2 - 1, 1 - point.y * 2), camera)
    return ray.ray.intersectSphere(globe, new Vector3())
  }
  function pointAt(event: MouseEvent) {
    const rect = button.getBoundingClientRect()
    return new Vector2((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
  }
  function readCursor(point = hit(cursor)) {
    if (point) reading.textContent = `選點：${siteLabel(siteAt(point, hours))}`
  }
  button.onpointermove = event => {
    button.classList.toggle('over-earth', Boolean(hit(pointAt(event))))
  }
  button.onfocus = () => {
    keyboard = button.matches(':focus-visible')
    if (keyboard) readCursor()
    redraw()
  }
  button.onblur = () => {
    keyboard = false
    reading.textContent = ''
    redraw()
  }
  button.onkeydown = event => {
    const direction = directions[event.key]
    if (!direction) return
    event.preventDefault()
    keyboard = true
    const next = cursor.clone().add(new Vector2(
      direction[0] * 9 / button.clientWidth, direction[1] * 9 / button.clientHeight,
    ))
    const point = hit(next)
    if (point) {
      cursor = next
      readCursor(point)
    }
    redraw()
  }
  button.onclick = event => {
    const point = hit(event.detail === 0 ? cursor : pointAt(event))
    if (point) visit(siteAt(point, hours))
  }
  return {
    get cursor() { return keyboard ? cursor : null },
    update(selectable: boolean, current: SkyState) {
      hours = current.hours
      if (button.hidden !== !selectable) button.hidden = !selectable
      if (!selectable || !hit(cursor)) cursor.set(.5, .5)
    },
  }
}
