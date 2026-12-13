import { coordinateLimits } from '../../lesson-contract'
import { cycleHours, initialSite, type Site } from './model'
import { initialGaze, initialOrbit } from './camera'
import { initialSurfaceFov, maxSurfaceFov, minSurfaceFov } from './camera-lens'

type View = 'space' | 'surface'
const transitionSeconds = 2

const initial = (playing: boolean) => ({
  hours: 0,
  playing,
  site: initialSite,
  gaze: initialGaze,
  orbit: initialOrbit,
  surfaceFov: initialSurfaceFov,
  view: 'space' as View,
  progress: 0,
  transition: null as null | { destination: View; elapsed: number },
})

export function createSimulation(initialPlaying = true) {
  let state = initial(initialPlaying)
  function finishTransition() {
    if (!state.transition) return
    state.view = state.transition.destination
    state.progress = state.view === 'surface' ? 1 : 0
    state.transition = null
  }
  function changeView(destination: View, reducedMotion: boolean) {
    if (state.transition || destination === state.view) return false
    state.transition = { destination, elapsed: 0 }
    if (reducedMotion) finishTransition()
    return true
  }
  function setSite(site: Site) {
    if (state.transition || !Number.isFinite(site.latitude) || !Number.isFinite(site.longitude)
      || Math.abs(site.latitude) > coordinateLimits.latitude || Math.abs(site.longitude) > coordinateLimits.longitude) return false
    state.site = site
    state.gaze = initialGaze
    state.surfaceFov = initialSurfaceFov
    return true
  }
  return {
    get state() { return state },
    togglePlaying() {
      if (!state.transition) state.playing = !state.playing
    },
    setTime(hours: number) {
      if (!state.transition && Number.isFinite(hours)) state.hours = Math.min(cycleHours, Math.max(0, hours))
    },
    changeView,
    setSite,
    visit(site: Site, reducedMotion: boolean) {
      if (!setSite(site)) return false
      if (state.view === 'space') changeView('surface', reducedMotion)
      return true
    },
    turn(bearing: number, elevation: number) {
      if (state.transition) return false
      const field = state.view === 'surface' ? 'gaze' : 'orbit'
      const from = state[field]
      const minElevation = field === 'gaze' ? -30 : -82
      const maxElevation = field === 'gaze' ? 90 : 82
      const next = {
        bearing: ((from.bearing + bearing) % 360 + 360) % 360,
        elevation: Math.max(minElevation, Math.min(maxElevation, from.elevation + elevation)),
      }
      if (next.bearing === from.bearing && next.elevation === from.elevation) return false
      state[field] = next
      return true
    },
    zoom(degrees: number) {
      if (state.transition || state.view !== 'surface' || !Number.isFinite(degrees)) return false
      const next = Math.max(minSurfaceFov, Math.min(maxSurfaceFov, state.surfaceFov + degrees))
      if (next === state.surfaceFov) return false
      state.surfaceFov = next
      return true
    },
    finishTransition,
    tick(seconds: number) {
      if (state.transition) {
        const transition = state.transition
        transition.elapsed += seconds
        const fraction = Math.min(1, transition.elapsed / transitionSeconds)
        state.progress = transition.destination === 'surface' ? fraction : 1 - fraction
        if (fraction === 1) finishTransition()
      } else if (state.playing) {
        state.hours = (state.hours + seconds * 1.5) % cycleHours
      }
    },
    reset(playing = initialPlaying) { state = initial(playing) },
  }
}
