export function illuminationAt(altitude: number) {
  const angle = altitude * Math.PI / 180
  const intensity = Math.sin(angle)
  return { angle, intensity, footprint: 1 / intensity }
}
