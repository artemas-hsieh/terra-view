import { describe, expect, it } from 'vitest'
import { siteAt, skyAt, visibleEquator } from './model'

describe('北緯 25° 的天球赤道星', () => {
  it.each([[22, 90, 0], [4, 180, 65], [10, 270, 0]])('%s 模擬時的方位與高度', (hours, azimuth, altitude) => {
    const sky = skyAt(hours)
    expect(sky.azimuth).toBeCloseTo(azimuth)
    expect(sky.altitude).toBeCloseTo(altitude)
    expect(sky.visible).toBe(true)
  })

  it('地平線下不可見，星軌取樣僅保留地平線上方', () => {
    expect(skyAt(12).visible).toBe(false)
    expect(skyAt(12).altitude).toBeLessThan(0)
    const locations = [{ latitude: -48, longitude: 170 }, { latitude: 0, longitude: 0 }, { latitude: 90, longitude: 0 }]
    for (const location of locations) {
      const sky = skyAt(7, location)
      for (let i = 0; i <= 36; i++) {
        const direction = visibleEquator(sky, i / 36)
        expect(direction.y).toBeCloseTo(0)
        expect(direction.dot(sky.up)).toBeGreaterThanOrEqual(-1e-12)
      }
    }
  })

  it('地球自轉一周回到相同幾何，星方向始終固定', () => {
    const start = skyAt(0)
    const end = skyAt(24)
    expect(start.visible).toBe(true)
    expect(start.observer.distanceTo(end.observer)).toBeLessThan(1e-12)
    expect(start.azimuth).toBeCloseTo(end.azimuth!)
    expect(start.star.equals(skyAt(12).star)).toBe(true)
    expect(start.east.dot(start.up)).toBeCloseTo(0)
    expect(start.north.dot(start.up)).toBeCloseTo(0)
    expect(start.east.dot(start.north)).toBeCloseTo(0)
  })
})

describe('地球選點與當地天空', () => {
  it('同一地表位置在不同模擬時刻仍可還原緯度與經度', () => {
    const site = { latitude: -32.5, longitude: 118 }
    for (const hours of [0, 6, 11.5, 23.75]) {
      const picked = siteAt(skyAt(hours, site).observer, hours)
      expect(picked.latitude).toBeCloseTo(site.latitude)
      expect(picked.longitude).toBeCloseTo(site.longitude)
    }
  })

  it('天球赤道星在南半球往北上中天，增加 60° 經度讓上中天提前 4 模擬時', () => {
    const south = skyAt(0, { latitude: -35, longitude: 60 })
    expect(south.altitude).toBeCloseTo(55)
    expect(south.azimuth).toBeCloseTo(0)
    const equator = skyAt(0, { latitude: 0, longitude: 60 })
    expect(equator.altitude).toBe(90)
    expect(equator.azimuth).toBeNull()
    expect(skyAt(6, { latitude: 90, longitude: 0 }).altitude).toBe(0)
  })
})
