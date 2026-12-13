import { expect, it } from 'vitest'
import { illuminationAt } from './model'

it.each([[90, 1, 1], [30, 2, .5]])('高度角 %s° 的受光面積與單位面積受光強度', (altitude, footprint, intensity) => {
  const result = illuminationAt(altitude)
  expect(result.footprint).toBeCloseTo(footprint)
  expect(result.intensity).toBeCloseTo(intensity)
})

it('降低高度角時面積增加，但同一束光的總能量不變', () => {
  expect(illuminationAt(15).footprint).toBeGreaterThan(illuminationAt(30).footprint)
  for (let altitude = 15; altitude <= 90; altitude++) {
    const { footprint, intensity } = illuminationAt(altitude)
    expect(footprint * intensity).toBeCloseTo(1)
  }
})
