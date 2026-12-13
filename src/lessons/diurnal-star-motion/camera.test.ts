import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { cameraPose, eyeHeight, initialGaze, initialOrbit } from './camera'
import { cameraLens, initialSurfaceFov, maxSurfaceFov, minSurfaceFov, projectToLens } from './camera-lens'
import { initialSite, radius, skyAt, skyDirection } from './model'
import { createSimulation } from './simulation'

describe('雙向轉場', () => {
  it('在整周各時刻沿連續路徑前進，鏡頭不進入球體', () => {
    for (let hours = 0; hours <= 24; hours += .5) {
      const sky = skyAt(hours)
      let last = cameraPose(sky, 0)
      for (let i = 1; i <= 100; i++) {
        const pose = cameraPose(sky, i / 100)
        expect(pose.position.length()).toBeGreaterThan(radius)
        expect(pose.position.distanceTo(last.position)).toBeLessThan(1)
        expect(pose.rotation.angleTo(last.rotation)).toBeLessThan(.4)
        last = pose
      }
      expect(last.position.distanceTo(sky.observer)).toBeCloseTo(eyeHeight, 8)
      const forward = new Vector3(0, 0, -1).applyQuaternion(last.rotation)
      expect(forward.dot(sky.up)).toBeCloseTo(Math.sin(initialGaze.elevation * Math.PI / 180))
      expect(forward.dot(sky.east)).toBeCloseTo(Math.cos(initialGaze.elevation * Math.PI / 180))
    }
  })

  it('使用同一條路徑反向返回，轉場期間保持時間並鎖定變更', () => {
    const sim = createSimulation(false)
    sim.setTime(4)
    const start = cameraPose(skyAt(4), sim.state.progress)
    sim.togglePlaying()
    sim.changeView('surface', false)
    sim.tick(.5)
    const onWay = cameraPose(skyAt(4), sim.state.progress)
    sim.setTime(11)
    sim.changeView('space', true)
    sim.togglePlaying()
    sim.tick(1.5)
    expect(sim.state).toMatchObject({ hours: 4, view: 'surface', playing: true, progress: 1 })
    sim.changeView('space', false)
    sim.tick(1.5)
    expect(cameraPose(skyAt(4), sim.state.progress).position.distanceTo(onWay.position)).toBeCloseTo(0)
    sim.tick(.5)
    expect(cameraPose(skyAt(4), sim.state.progress).position.distanceTo(start.position)).toBeCloseTo(0)
    sim.tick(.5)
    expect(sim.state.hours).toBeGreaterThan(4)
  })

  it('轉場中能重設，減少動態效果直接顯示同一終點', () => {
    const sim = createSimulation(false)
    sim.setTime(7)
    sim.changeView('surface', true)
    expect(sim.state).toMatchObject({ hours: 7, view: 'surface', progress: 1, transition: null })
    sim.changeView('space', false)
    sim.tick(.5)
    sim.reset()
    sim.tick(4)
    expect(sim.state).toEqual({
      hours: 0, view: 'space', progress: 0, site: initialSite, gaze: initialGaze, orbit: initialOrbit,
      surfaceFov: initialSurfaceFov, playing: false, transition: null,
    })
  })

  it('選兩個不同位置均抵達對應的地表；轉場中再次選點不改變位置或時間', () => {
    const sim = createSimulation()
    sim.setTime(6.5)
    const locations = [{ latitude: -35, longitude: 120 }, { latitude: 70, longitude: -90 }]
    const endpoints = locations.map(site => {
      expect(sim.visit(site, false)).toBe(true)
      sim.tick(.7)
      expect(sim.visit(initialSite, true)).toBe(false)
      sim.tick(1.3)
      expect(sim.state).toMatchObject({ hours: 6.5, site, view: 'surface' })
      const sky = skyAt(sim.state.hours, sim.state.site)
      const pose = cameraPose(sky, sim.state.progress)
      expect(pose.position.distanceTo(sky.observer)).toBeCloseTo(eyeHeight, 8)
      sim.changeView('space', true)
      return pose.position
    })
    expect(endpoints[0].distanceTo(endpoints[1])).toBeGreaterThan(1)
  })

  it('地表可直接前往有效座標；無效座標不改變位置或時間', () => {
    const sim = createSimulation()
    sim.setTime(8)
    sim.changeView('surface', true)
    const site = { latitude: -90, longitude: 180 }
    expect(sim.visit(site, false)).toBe(true)
    for (const invalid of [{ latitude: 90.001, longitude: 0 }, { latitude: 0, longitude: -181 }, { latitude: NaN, longitude: 0 }]) {
      expect(sim.visit(invalid, false)).toBe(false)
    }
    expect(sim.state).toMatchObject({ hours: 8, site, view: 'surface', transition: null })
  })

  it('預設播放，重設後重新播放；逐步引導可重設為暫停', () => {
    const sim = createSimulation()
    sim.tick(1)
    expect(sim.state).toMatchObject({ hours: 1.5, playing: true })
    sim.togglePlaying()
    sim.tick(1)
    expect(sim.state.hours).toBe(1.5)
    sim.reset()
    expect(sim.state).toMatchObject({ hours: 0, playing: true })
    sim.reset(false)
    sim.tick(1)
    expect(sim.state).toMatchObject({ hours: 0, playing: false })
  })

  it('地表能轉頭至天頂，保持同一觀察位置和時間；返回時由轉頭後的角度接續', () => {
    const sim = createSimulation()
    sim.setTime(4)
    sim.changeView('surface', true)
    const sky = skyAt(sim.state.hours, sim.state.site)
    const first = cameraPose(sky, 1, sim.state.gaze)
    expect(sim.turn(-100, 100)).toBe(true)
    expect(sim.state).toMatchObject({ hours: 4, site: initialSite, gaze: { bearing: 350, elevation: 90 } })
    const zenith = cameraPose(sky, 1, sim.state.gaze)
    expect(zenith.position.distanceTo(first.position)).toBeCloseTo(0)
    expect(new Vector3(0, 0, -1).applyQuaternion(zenith.rotation).dot(sky.up)).toBeCloseTo(1)
    sim.changeView('space', false)
    expect(sim.turn(15, -15)).toBe(false)
    sim.tick(.02)
    const returning = cameraPose(sky, sim.state.progress, sim.state.gaze)
    expect(returning.rotation.angleTo(zenith.rotation)).toBeLessThan(.01)
  })

  it('太空環繞只改變觀看位置，選點後來回仍用環繞後的太空位置', () => {
    const sim = createSimulation()
    sim.setTime(2)
    const sky = skyAt(sim.state.hours, sim.state.site)
    const before = cameraPose(sky, 0)
    expect(sim.turn(78, 22)).toBe(true)
    const { orbit, gaze } = sim.state
    const after = cameraPose(sky, 0, gaze, orbit)
    expect(after.position.distanceTo(before.position)).toBeGreaterThan(1)
    expect(after.position.length()).toBeCloseTo(before.position.length())
    expect(sim.state).toMatchObject({ hours: 2, site: initialSite, gaze: initialGaze })

    sim.visit({ latitude: -22, longitude: 45 }, false)
    const selected = skyAt(sim.state.hours, sim.state.site)
    expect(cameraPose(selected, 0, sim.state.gaze, sim.state.orbit).position.distanceTo(after.position)).toBeCloseTo(0)
    sim.finishTransition()
    sim.changeView('space', true)
    expect(sim.state.orbit).toEqual(orbit)
  })
})

describe('地表視野', () => {
  it('縮放有上下限，不改動時刻、視線或位置，轉場期間鎖定', () => {
    const sim = createSimulation()
    sim.setTime(7)
    expect(sim.zoom(10)).toBe(false)
    sim.changeView('surface', false)
    expect(sim.zoom(10)).toBe(false)
    sim.finishTransition()
    expect(sim.zoom(500)).toBe(true)
    expect(sim.state.surfaceFov).toBe(maxSurfaceFov)
    expect(sim.zoom(1)).toBe(false)
    expect(sim.zoom(-500)).toBe(true)
    expect(sim.zoom(-1)).toBe(false)
    expect(sim.state).toMatchObject({ hours: 7, gaze: initialGaze, site: initialSite, surfaceFov: minSurfaceFov })
    sim.changeView('space', true)
    sim.changeView('surface', true)
    expect(sim.state.surfaceFov).toBe(minSurfaceFov)
    sim.changeView('space', true)
    sim.visit({ latitude: -20, longitude: 45 }, true)
    expect(sim.state.surfaceFov).toBe(initialSurfaceFov)
  })

  it('地平參考線、30° 和 60° 線在不同方位、俯仰及縮放量下維持角度與順序', () => {
    const radians = Math.PI / 180
    const sky = skyAt(3, { latitude: -30, longitude: 80 })
    for (const fov of [minSurfaceFov, initialSurfaceFov, maxSurfaceFov]) {
      const lens = cameraLens(fov, 1.7, 1)
      expect(projectToLens(new Vector3(0, Math.sin(fov * radians / 2), -Math.cos(fov * radians / 2)), lens, 1.7).y)
        .toBeCloseTo(1)
      for (const gaze of [{ bearing: 40, elevation: 16 }, { bearing: 217, elevation: 36 }]) {
        const rotation = cameraPose(sky, 1, gaze).rotation.invert()
        const lines = [0, 30, 60].map(altitude => {
          return [-24, 0, 24].map(offset => {
            const direction = skyDirection(sky, (gaze.bearing + offset) * radians, altitude * radians)
            expect(Math.asin(direction.dot(sky.up)) / radians).toBeCloseTo(altitude)
            return projectToLens(direction.applyQuaternion(rotation), lens, 1.7).y
          })
        })
        for (const [left, center, right] of lines) {
          expect(left).toBeCloseTo(right)
          expect(left).toBeGreaterThan(center)
        }
        for (let i = 0; i < 3; i++) {
          expect(lines[0][i]).toBeLessThan(lines[1][i])
          expect(lines[1][i]).toBeLessThan(lines[2][i])
        }
      }
    }
  })
})
