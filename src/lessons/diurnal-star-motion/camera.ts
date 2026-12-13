import { Matrix4, Quaternion, Vector3 } from 'three'
import { axis, radius, type SkyState } from './model'

const overview = new Vector3(-4.4, 2.25, 5.6)
const orbitRadius = overview.length()
const radians = Math.PI / 180
const origin = new Vector3()
const identity = new Quaternion()
export const eyeHeight = .00025
export const initialGaze = { bearing: 90, elevation: 16 }
export const initialOrbit = {
  bearing: Math.atan2(overview.x, overview.z) / radians + 360,
  elevation: Math.asin(overview.y / orbitRadius) / radians,
}
export type CameraAngles = typeof initialGaze

const look = (position: Vector3, target: Vector3, up: Vector3) =>
  new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(position, target, up))
const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

export function cameraPose(sky: SkyState, progress: number, gaze = initialGaze, orbit = initialOrbit) {
  const spaceBearing = orbit.bearing * radians
  const spaceElevation = orbit.elevation * radians
  const horizontal = Math.cos(spaceElevation)
  const spacePosition = new Vector3(
    Math.sin(spaceBearing) * horizontal, Math.sin(spaceElevation), Math.cos(spaceBearing) * horizontal,
  ).multiplyScalar(orbitRadius)
  const spaceRotation = look(spacePosition, origin, axis)
  const aligned = sky.up.clone().multiplyScalar(orbitRadius)
  const bearing = gaze.bearing * radians
  const heading = sky.north.clone().multiplyScalar(Math.cos(bearing)).addScaledVector(sky.east, Math.sin(bearing))
  const alignedRotation = look(aligned, sky.observer, heading)

  if (progress <= 0.4) {
    const t = ease(progress / 0.4)
    // Slerp the direction, not the position: even a long orbit stays outside Earth.
    const turn = new Quaternion().setFromUnitVectors(spacePosition.clone().normalize(), sky.up)
    const partialTurn = identity.clone().slerp(turn, t)
    const position = spacePosition.clone().applyQuaternion(partialTurn)
    const roll = turn.multiply(spaceRotation).invert().multiply(alignedRotation)
    const rotation = partialTurn.multiply(spaceRotation).multiply(identity.clone().slerp(roll, t))
    return { position, rotation, local: 0 }
  }

  const t = ease((progress - 0.4) / 0.6)
  const distance = radius + eyeHeight + (orbitRadius - radius - eyeHeight) * (1 - t) ** 4
  const position = sky.up.clone().multiplyScalar(distance)
  // Use a fixed horizontal axis, including when the camera points straight up.
  const pitch = (Math.PI / 2 + gaze.elevation * radians) * ease((t - .27) / .71)
  const right = heading.cross(sky.up)
  const rotation = new Quaternion().setFromAxisAngle(right, pitch).multiply(alignedRotation)
  return {
    position,
    rotation,
    local: ease((t - .36) / .62),
  }
}
