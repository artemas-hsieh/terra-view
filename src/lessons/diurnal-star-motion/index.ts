import type { MountLesson } from '../../lesson-contract'
import { skyAt, type Site } from './model'
import { createSimulation } from './simulation'
import { createView } from './view'

const directions = ['北', '東北', '東', '東南', '南', '西南', '西', '西北']
const drawingError = '此瀏覽器目前無法繪製 3D 場景。你仍可開啟「怎麼操作」閱讀模型說明。'

export const mountLesson: MountLesson = (viewport, output) => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const simulation = createSimulation(!motion.matches)
  let animation: number | undefined
  let last: number | undefined
  let destroyed = false
  let drawingFailed = false
  let guideAfterTransition: 'visit' | 'space' | undefined
  let restoreSceneFocus = false
  const stop = () => {
    if (animation !== undefined) cancelAnimationFrame(animation)
    animation = undefined
    last = undefined
  }
  const fail = () => {
    drawingFailed = true
    stop()
    output.fail(drawingError)
  }
  const view = (() => {
    try { return createView(viewport, visit, turn, zoom, fail) }
    catch { fail(); return undefined }
  })()

  function show() {
    const state = simulation.state
    const sky = skyAt(state.hours, state.site)
    const locked = state.transition !== null
    view?.render(sky, state.progress, state.gaze, state.orbit, state.surfaceFov, !locked)
    output.control('coordinates', { disabled: locked })
    output.control('view', { value: state.transition?.destination ?? state.view, disabled: locked })
    output.control('time', { value: Math.round(state.hours * 4) / 4, disabled: locked })
    output.control('play', { label: state.playing ? '暫停時間' : '播放時間', disabled: locked })
    const clock = state.hours.toFixed(1)
    const direction = sky.azimuth === null ? '' : directions[Math.round(sky.azimuth / 45) % 8]
    const angle = `高度角 ${sky.altitude.toFixed(1)}°`
    const azimuth = sky.azimuth === null ? '方位角未定' : `方位角 ${sky.azimuth.toFixed(1)}°`
    const observation = sky.altitude === 0 ? `目標星在${direction}方地平線`
      : !sky.visible ? '目標星低於地平線'
      : sky.azimuth === null ? '目標星在天頂' : `目標星在${direction}方`
    const timeStatus = locked ? '轉場中，時間暫停' : state.playing ? '播放中' : '已暫停'
    output.summary(`${timeStatus}｜經過 ${clock} 時｜${observation}（${angle}，${azimuth}）。`)
    if (!locked && guideAfterTransition) {
      const event = guideAfterTransition
      guideAfterTransition = undefined
      if (event === 'visit') output.control('coordinates', { status: '已抵達指定位置' })
      output.guideEvent?.(event)
    }
    if (!locked && restoreSceneFocus) {
      restoreSceneFocus = false
      if (document.activeElement === document.body) viewport.focus({ preventScroll: true })
    }
  }

  function visit(site: Site) {
    if (!simulation.visit(site, motion.matches)) return
    stop()
    restoreSceneFocus = viewport.contains(document.activeElement)
    guideAfterTransition = 'visit'
    output.control('coordinates', { value: site, status: '前往地表…' })
    show()
    schedule()
  }

  function turn(bearing: number, elevation: number) {
    if (!simulation.turn(bearing, elevation)) return
    show()
    if (simulation.state.view === 'surface') output.guideEvent?.('look')
  }

  function zoom(degrees: number) {
    if (simulation.zoom(degrees)) show()
  }

  function schedule() {
    const { playing, transition } = simulation.state
    if (!destroyed && !drawingFailed && view && animation === undefined && (playing || transition)) {
      animation = requestAnimationFrame(tick)
    }
  }

  function tick(now: number) {
    animation = undefined
    const seconds = last === undefined ? 0 : Math.min(.1, (now - last) / 1000)
    last = now
    simulation.tick(seconds)
    show()
    schedule()
    if (animation === undefined) last = undefined
  }

  const motionChange = () => {
    if (motion.matches && simulation.state.transition) {
      simulation.finishTransition()
      last = undefined
      show()
    }
  }
  motion.addEventListener('change', motionChange)
  if (view) {
    output.control('coordinates', { value: simulation.state.site })
    show()
    schedule()
  }
  return {
    handleControl(id, value) {
      if (!view || drawingFailed || simulation.state.transition) return
      if (id === 'coordinates' && typeof value === 'object') {
        if (simulation.setSite(value)) {
          output.control('coordinates', { status: '已更新觀察位置' })
          show()
        }
        return
      }
      if (id === 'view' && value === 'surface' && output.commitControl?.('coordinates') === false) {
        show()
        return
      }
      stop()
      let event: string | undefined
      if (id === 'view' && (value === 'surface' || value === 'space')) {
        if (simulation.changeView(value, motion.matches)) {
          output.control('coordinates', { status: value === 'surface' ? '前往地表…' : '' })
          guideAfterTransition = value === 'surface' ? 'visit' : 'space'
        }
      }
      if (id === 'time' && typeof value === 'number') {
        const before = simulation.state.hours
        simulation.setTime(value)
        if (simulation.state.hours !== before) event = 'time'
      }
      if (id === 'play') {
        simulation.togglePlaying()
        event = simulation.state.playing ? 'play' : 'pause'
      }
      show()
      if (event) output.guideEvent?.(event)
      schedule()
    },
    reset(options) {
      stop()
      simulation.reset(!options?.forGuide && !motion.matches)
      guideAfterTransition = undefined
      restoreSceneFocus = false
      output.control('coordinates', { value: simulation.state.site, status: '' })
      show()
      schedule()
    },
    dispose() {
      destroyed = true
      stop()
      motion.removeEventListener('change', motionChange)
      view?.dispose()
    },
  }
}
