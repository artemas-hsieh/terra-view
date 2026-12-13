import { Vector3 } from 'three'

export const radius = 1
export const cycleHours = 24
const initialPhase = -Math.PI / 3
const starDirection = new Vector3(0, 0, 1)
const degrees = 180 / Math.PI
export const axis = new Vector3(0, 1, 0)

export type Site = { latitude: number; longitude: number }
export const initialSite: Site = { latitude: 25, longitude: 0 }
export const earthRotation = (hours: number) => initialPhase + hours / cycleHours * 2 * Math.PI

export function siteLabel({ latitude, longitude }: Site) {
  const parallel = Math.abs(latitude) < .05 ? '赤道'
    : `${latitude > 0 ? '北緯' : '南緯'} ${Math.abs(latitude).toFixed(1)}°`
  const meridian = `${longitude < -.05 ? '西經' : '東經'} ${Math.abs(longitude).toFixed(1)}°`
  return `${parallel}、${meridian}`
}

export function siteAt(point: Vector3, hours: number): Site {
  const { x, y, z } = point.clone().normalize().applyAxisAngle(axis, -earthRotation(hours))
  return {
    latitude: Math.asin(Math.max(-1, Math.min(1, y))) * degrees,
    longitude: Math.hypot(x, z) < 1e-10 ? 0 : Math.atan2(x, z) * degrees,
  }
}

export function skyAt(hours: number, site = initialSite) {
  const rotation = earthRotation(hours)
  const meridian = rotation + site.longitude / degrees
  const latitude = site.latitude / degrees
  const sin = Math.sin(meridian)
  const cos = Math.cos(meridian)
  const east = new Vector3(cos, 0, -sin)
  const north = new Vector3(-Math.sin(latitude) * sin, Math.cos(latitude), -Math.sin(latitude) * cos)
  const up = new Vector3(Math.cos(latitude) * sin, Math.sin(latitude), Math.cos(latitude) * cos)
  const height = starDirection.dot(up)
  const altitude = Math.asin(Math.max(-1, Math.min(1, height)))
  const eastward = starDirection.dot(east)
  const northward = starDirection.dot(north)
  const azimuth = Math.hypot(eastward, northward) < 1e-10 ? null
    : (Math.atan2(eastward, northward) * degrees + 360) % 360
  return {
    hours, rotation, site, east, north, up, observer: up.clone().multiplyScalar(radius),
    star: starDirection.clone(), altitude: Math.abs(altitude) < 1e-10 ? 0 : altitude * degrees,
    azimuth, visible: height >= -1e-12,
  }
}

export type SkyState = ReturnType<typeof skyAt>

export function skyDirection({ up, north, east }: SkyState, bearing: number, elevation: number) {
  const horizontal = Math.cos(elevation)
  return up.clone().multiplyScalar(Math.sin(elevation))
    .addScaledVector(north, horizontal * Math.cos(bearing))
    .addScaledVector(east, horizontal * Math.sin(bearing))
}

// At either pole the equator lies along the horizon: the entire path grazes it.
export function visibleEquator(sky: SkyState, fraction: number) {
  const arc = Math.abs(sky.site.latitude) === 90 ? 2 * Math.PI : Math.PI
  const angle = arc * fraction
  const middle = new Vector3(sky.up.x, 0, sky.up.z).normalize()
  return sky.east.clone().multiplyScalar(Math.cos(angle)).addScaledVector(middle, Math.sin(angle))
}
