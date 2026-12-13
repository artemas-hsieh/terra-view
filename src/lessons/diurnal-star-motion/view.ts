import {
  AmbientLight, BufferGeometry, DirectionalLight, PerspectiveCamera,
  Points, PointsMaterial, Scene, Vector3, WebGLRenderer,
} from 'three'
import { cameraPose, type CameraAngles } from './camera'
import { cameraLens, createLensPass, projectToLens } from './camera-lens'
import { createEarth } from './earth'
import { radius, skyDirection, visibleEquator, type Site, type SkyState } from './model'
import { createSitePicker } from './site-picker'
import { bindCameraLook } from './camera-look'
import './view.css'

const mix = (start: number, end: number, t: number) => start + (end - start) * t
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const ink = '#f2f2f2'
const shadow = '#191919'
const tau = 2 * Math.PI
const toRadians = Math.PI / 180
const orbitRadius = 1.85
type Point = { x: number; y: number }
type Frame = {
  sky: SkyState; progress: number; gaze: CameraAngles; orbit: CameraAngles; surfaceFov: number; interactive: boolean
}

function createStarField() {
  const points = Array.from({ length: 620 }, (_, i) => {
    const y = 1 - (i + .5) / 310
    const horizontal = Math.sqrt(1 - y * y)
    const angle = i * Math.PI * (3 - Math.sqrt(5))
    return new Vector3(horizontal * Math.cos(angle), y, horizontal * Math.sin(angle)).multiplyScalar(45)
  })
  return new Points(
    new BufferGeometry().setFromPoints(points),
    new PointsMaterial({ color: '#858585', size: 1.25, sizeAttenuation: false }),
  )
}

export function createView(
  viewport: HTMLElement,
  onVisit: (site: Site) => void,
  onTurn: (bearing: number, elevation: number) => void,
  onZoom: (degrees: number) => void,
  onFailure: () => void,
) {
  const styles = getComputedStyle(viewport)
  const target = styles.getPropertyValue('--target').trim()
  const reference = styles.getPropertyValue('--reference').trim()
  const scienceFont = `${styles.getPropertyValue('--weight-heading')} ${styles.getPropertyValue('--type-science')} ${styles.fontFamily}`
  const noteFont = `${styles.getPropertyValue('--weight-regular')} ${styles.getPropertyValue('--type-note')} ${styles.fontFamily}`
  const overlay = document.createElement('canvas')
  const ctx = overlay.getContext('2d')!
  if (!ctx) throw new Error('Canvas 2D unavailable')
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!gl) throw new Error('WebGL 2 unavailable')
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  const lensPass = createLensPass(renderer)
  canvas.className = 'star-earth'
  canvas.setAttribute('aria-hidden', 'true')
  overlay.className = 'star-overlay'
  overlay.setAttribute('role', 'img')
  overlay.setAttribute('aria-label', '地球自轉、地平線與當地天空。當前目標星的數值見觀察資訊。')
  const captions = document.createElement('div')
  captions.className = 'star-captions'
  const hint = document.createElement('p')
  hint.className = 'star-look-hint'
  hint.hidden = true
  const spaceNotes = document.createElement('div')
  spaceNotes.className = 'star-space-notes'
  spaceNotes.hidden = true
  const equator = document.createElement('span')
  equator.className = 'star-science'
  equator.textContent = '天球赤道'
  const scaleNote = document.createElement('span')
  scaleNote.textContent = '距離非比例'
  spaceNotes.append(equator, scaleNote)
  captions.append(hint, spaceNotes)
  viewport.classList.add('star-viewport')
  viewport.setAttribute('role', 'region')
  viewport.setAttribute('aria-label', '三維觀察畫面')
  viewport.append(canvas, overlay, captions)

  const scene = new Scene()
  const camera = new PerspectiveCamera(38, 1, .00005, 60)
  const earth = createEarth()
  const stars = createStarField()
  const light = new DirectionalLight('#edf6ff', 2.2)
  light.position.set(-3, 5, 6)
  scene.add(earth.group, stars, new AmbientLight('#b7d5ed', 1.65), light)

  let width = 0
  let height = 0
  let spaceFov = 38
  let lens = cameraLens(spaceFov, 1, 0)
  let frame: Frame | undefined
  let lost = false
  const picker = createSitePicker(viewport, camera, onVisit, () => { if (frame) draw(frame) })
  const look = bindCameraLook(viewport, onTurn, onZoom)
  const loseContext = (event: Event) => {
    event.preventDefault()
    lost = true
    look.update(null)
    onFailure()
  }
  canvas.addEventListener('webglcontextlost', loseContext)

  function project(position: Vector3): Point | undefined {
    const local = position.clone().applyMatrix4(camera.matrixWorldInverse)
    if (local.z >= -camera.near) return
    const { x, y } = projectToLens(local, lens, camera.aspect)
    // Drop points near the back of the view before their perspective coordinates diverge.
    if (Math.abs(x) > 2.5 || Math.abs(y) > 2.5) return
    return { x: width * (x + 1) / 2, y: height * (1 - y) / 2 }
  }

  function inFrame(point: Point | undefined, padding = 0): point is Point {
    return !!point && point.x > padding && point.x < width - padding && point.y > padding && point.y < height - padding
  }

  function text(label: string, point: Point, color: string, align: CanvasTextAlign = 'center', font = scienceFont) {
    ctx.save()
    ctx.font = font
    ctx.textBaseline = 'middle'
    ctx.textAlign = align
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.strokeStyle = shadow
    ctx.fillStyle = color
    ctx.strokeText(label, point.x, point.y)
    ctx.fillText(label, point.x, point.y)
    ctx.restore()
  }

  function obscuredByEarth(position: Vector3) {
    const sightline = position.clone().sub(camera.position)
    const closest = clamp(-camera.position.dot(sightline) / sightline.lengthSq())
    return camera.position.clone().addScaledVector(sightline, closest).lengthSq() < radius ** 2
  }

  function trace(positionAt: (fraction: number) => Vector3, color: string, lineWidth = 1, dash: number[] = []) {
    ctx.strokeStyle = color
    ctx.lineWidth = lineWidth
    ctx.setLineDash(dash)
    ctx.beginPath()
    let connected = false
    for (let i = 0; i <= 120; i++) {
      const position = positionAt(i / 120)
      const point = obscuredByEarth(position) ? undefined : project(position)
      if (point && connected) ctx.lineTo(point.x, point.y)
      else if (point) ctx.moveTo(point.x, point.y)
      connected = point !== undefined
    }
    ctx.stroke()
    ctx.setLineDash([])
  }

  function mark(position: Point, size: number, color: string) {
    ctx.strokeStyle = shadow
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(position.x, position.y, size, 0, tau)
    ctx.stroke()
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.stroke()
  }

  function drawRotation() {
    const positionAt = (angle: number) => new Vector3(1.21 * Math.sin(angle), -.38, 1.21 * Math.cos(angle))
    trace(fraction => positionAt(tau * fraction), ink, 1.7)
    const front = Math.atan2(camera.position.x, camera.position.z)
    const tip = positionAt(front + .68)
    const arrow = project(tip)
    const before = project(positionAt(front + .63))
    if (!inFrame(arrow, 10) || !before || obscuredByEarth(tip)) return
    const angle = Math.atan2(arrow.y - before.y, arrow.x - before.x)
    ctx.save()
    ctx.translate(arrow.x, arrow.y)
    ctx.rotate(angle)
    ctx.fillStyle = ink
    ctx.strokeStyle = shadow
    ctx.lineWidth = 1.5
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(9, 0)
    ctx.lineTo(-5, 6)
    ctx.lineTo(-5, -6)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
    ctx.restore()
    const label = { x: Math.max(28, Math.min(width - 28, arrow.x)), y: arrow.y < height - 24 ? arrow.y + 16 : arrow.y - 16 }
    text('地球自轉', label, '#fff', 'center', noteFont)
  }

  function drawStar(position: Vector3, opacity: number) {
    const point = project(position)
    if (!inFrame(point, 8) || opacity <= 0 || obscuredByEarth(position)) return
    ctx.globalAlpha = opacity
    ctx.save()
    ctx.translate(point.x, point.y)
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = target
    ctx.strokeStyle = shadow
    ctx.lineWidth = 2
    ctx.fillRect(-5.5, -5.5, 11, 11)
    ctx.strokeRect(-5.5, -5.5, 11, 11)
    ctx.restore()
    const align = point.x > width - 66 ? 'right' : 'left'
    const y = point.y < 25 ? point.y + 15 : point.y - 13
    text('目標星', { x: point.x + (align === 'left' ? 11 : -11), y }, target, align)
    ctx.globalAlpha = 1
  }

  function drawGuides({ sky, progress, gaze }: Frame, local: number) {
    const origin = camera.position.clone().multiplyScalar(local)
    const skyPosition = (direction: Vector3) => origin.clone().addScaledVector(direction, orbitRadius)
    const anchor = sky.observer.clone().addScaledVector(sky.up, .015).lerp(camera.position, local)
    const span = mix(.34, orbitRadius, local)
    const skyAtAngle = (bearing: number, elevation = 0) =>
      anchor.clone().addScaledVector(skyDirection(sky, bearing, elevation), span)
    const nearSide = sky.up.dot(camera.position) > radius

    if (local < 1) {
      ctx.globalAlpha = 1 - local
      trace(fraction => skyPosition(new Vector3(Math.sin(fraction * tau), 0, Math.cos(fraction * tau))), reference)
      ctx.globalAlpha = 1
    }
    if (progress < .58) {
      ctx.globalAlpha = clamp((.58 - progress) / .12)
      drawRotation()
      ctx.globalAlpha = 1
    }
    if (nearSide || local > 0) {
      trace(fraction => skyAtAngle(tau * fraction), reference, 1.55)
      for (const [index, label] of ['北', '東', '南', '西'].entries()) {
        const position = skyAtAngle(index * Math.PI / 2)
        const point = project(position)
        if (inFrame(point, 12) && !obscuredByEarth(position)) text(label, { x: point.x, y: point.y - 12 }, reference)
      }
    }
    if (local > 0) {
      ctx.globalAlpha = local
      trace(fraction => anchor.clone()
        .addScaledVector(sky.north, Math.cos(fraction * Math.PI) * span)
        .addScaledVector(sky.up, Math.sin(fraction * Math.PI) * span), '#a7dceb82')
      for (const altitude of [30, 60]) {
        const elevation = altitude * toRadians
        trace(fraction => skyAtAngle(tau * fraction, elevation), '#a7dceb67', 1, [2, 4])
        const position = skyAtAngle((gaze.bearing - 19) * toRadians, elevation)
        const point = obscuredByEarth(position) ? undefined : project(position)
        if (inFrame(point, 25)) text(`${altitude}°`, { x: point.x, y: point.y - 9 }, reference)
      }
      // This particular star's daily path lies on the celestial equator.
      trace(fraction => skyPosition(visibleEquator(sky, fraction)), target, 1.85, [6, 5])
      ctx.globalAlpha = 1
    }

    drawStar(skyPosition(sky.star), sky.visible ? 1 : 1 - local)
    const observer = project(sky.observer.clone().addScaledVector(sky.up, .009))
    if (nearSide && progress < .63 && inFrame(observer, 8)) {
      ctx.globalAlpha = clamp((.63 - progress) / .18)
      mark(observer, 5.5, reference)
      const align = observer.x > width - 68 ? 'right' : 'left'
      text('觀察者', { x: observer.x + (align === 'left' ? 25 : -25), y: observer.y + 15 }, ink, align)
      ctx.globalAlpha = 1
    }
    if (progress === 1) {
      const horizon = project(skyAtAngle(gaze.bearing * toRadians))
      if (inFrame(horizon, 20)) text('地平線 0°', { x: horizon.x, y: horizon.y + 13 }, ink)
      const zenith = project(skyAtAngle(0, Math.PI / 2))
      if (inFrame(zenith, 20)) {
        mark(zenith, 3, reference)
        text('天頂', { x: zenith.x, y: zenith.y + 16 }, reference)
      }
    }
  }

  function draw(current: Frame) {
    if (lost || !width || !height) return
    const { sky, progress, gaze, orbit, surfaceFov, interactive } = current
    const pose = cameraPose(sky, progress, gaze, orbit)
    lens = cameraLens(mix(spaceFov, surfaceFov, pose.local), camera.aspect, pose.local)
    camera.fov = lens.renderFov
    camera.updateProjectionMatrix()
    camera.position.copy(pose.position)
    camera.quaternion.copy(pose.rotation)
    camera.updateMatrixWorld()
    earth.group.rotation.y = sky.rotation
    lensPass.render(scene, camera, lens)
    ctx.clearRect(0, 0, width, height)
    const mode = !interactive ? null : progress === 0 ? 'space' : 'surface'
    picker.update(mode === 'space', sky)
    look.update(mode)
    const hintText = mode === 'surface'
      ? '右鍵拖曳或方向鍵轉頭｜滾輪或 ＋／－ 縮放'
      : '點選地球前往地表｜右鍵拖曳繞看地球'
    if (hint.textContent !== hintText) hint.textContent = hintText
    if (hint.hidden === Boolean(mode)) hint.hidden = !mode
    if (spaceNotes.hidden === (mode === 'space')) spaceNotes.hidden = mode !== 'space'
    drawGuides(current, pose.local)
    const cursor = picker.cursor
    if (progress === 0 && cursor) {
      const point = { x: cursor.x * width, y: cursor.y * height }
      mark(point, 8, ink)
      text('Enter 前往', { x: point.x, y: point.y - 22 }, ink, 'center', noteFont)
    }
  }

  const resize = () => {
    width = viewport.clientWidth
    height = viewport.clientHeight
    if (!width || !height) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    lensPass.resize(canvas.width, canvas.height)
    overlay.width = Math.round(width * ratio)
    overlay.height = Math.round(height * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    camera.aspect = width / height
    spaceFov = 2 * Math.atan(Math.max(.33, .43 / camera.aspect)) / toRadians
    if (frame) draw(frame)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(viewport)
  resize()
  return {
    render(sky: SkyState, progress: number, gaze: CameraAngles, orbit: CameraAngles, surfaceFov: number, interactive: boolean) {
      frame = { sky, progress, gaze, orbit, surfaceFov, interactive }
      draw(frame)
    },
    dispose() {
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', loseContext)
      look.dispose()
      earth.dispose()
      stars.geometry.dispose()
      stars.material.dispose()
      lensPass.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      viewport.replaceChildren()
      for (const attribute of ['tabindex', 'role', 'aria-label']) viewport.removeAttribute(attribute)
      viewport.classList.remove('star-viewport')
    },
  }
}
