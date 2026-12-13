import { CanvasTexture, Color, Group, Mesh, MeshPhongMaterial, SphereGeometry, SRGBColorSpace } from 'three'
import { radius } from './model'

// Hand-drawn silhouettes are approximate orientation cues.
const land = [
  [[-167, 64], [-136, 59], [-128, 48], [-120, 32], [-100, 18], [-83, 8], [-78, 18], [-97, 23], [-82, 31], [-66, 45], [-53, 51], [-59, 62], [-88, 72], [-115, 74], [-142, 70]],
  [[-82, 10], [-67, 11], [-49, 0], [-36, -9], [-46, -23], [-53, -34], [-69, -55], [-74, -44], [-72, -18], [-80, -4]],
  [[-54, 60], [-40, 64], [-22, 78], [-45, 83], [-67, 76]],
  [[-11, 37], [4, 45], [-10, 53], [10, 61], [20, 71], [44, 66], [61, 72], [110, 73], [145, 69], [174, 65], [161, 54], [140, 53], [128, 38], [118, 24], [106, 20], [102, 4], [92, 19], [79, 8], [70, 24], [58, 25], [53, 14], [43, 13], [35, 31], [23, 36], [15, 42], [1, 37]],
  [[-17, 15], [-10, 32], [10, 37], [29, 31], [44, 12], [51, 10], [40, -15], [32, -28], [19, -35], [10, -18], [7, -3], [-6, 4], [-15, 6]],
  [[113, -22], [122, -15], [138, -12], [144, -15], [152, -25], [145, -39], [130, -35], [115, -34]],
  [[94, 4], [108, -2], [115, -8], [105, -7], [96, -3]], [[116, 5], [125, 1], [121, -5], [115, -3]],
  [[-180, -78], [-145, -75], [-100, -72], [-70, -62], [-56, -73], [0, -70], [46, -66], [95, -67], [140, -71], [180, -78], [180, -90], [-180, -90]],
]

function mapTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const x = (lon: number) => (lon + 180) / 360 * canvas.width
  const y = (lat: number) => (90 - lat) / 180 * canvas.height
  ctx.fillStyle = '#285877'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (const coast of land) {
    ctx.beginPath()
    coast.forEach(([lon, lat], index) => {
      if (index === 0) ctx.moveTo(x(lon), y(lat))
      else ctx.lineTo(x(lon), y(lat))
    })
    ctx.closePath()
    ctx.fillStyle = '#678c86'
    ctx.strokeStyle = '#94b4a4'
    ctx.lineWidth = 1.3
    ctx.fill()
    ctx.stroke()
  }
  ctx.strokeStyle = '#a7dceb4a'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let lon = -180; lon < 180; lon += 30) {
    ctx.moveTo(x(lon), 0)
    ctx.lineTo(x(lon), canvas.height)
  }
  for (let lat = -60; lat <= 60; lat += 15) {
    ctx.moveTo(0, y(lat))
    ctx.lineTo(canvas.width, y(lat))
  }
  ctx.stroke()
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

export function createEarth() {
  const texture = mapTexture()
  const sphere = new Mesh(new SphereGeometry(radius, 192, 144), new MeshPhongMaterial({
    map: texture, shininess: 12, specular: new Color('#274963'),
  }))
  // Put the texture's prime meridian on the model's local +Z axis.
  sphere.rotation.y = -Math.PI / 2
  const group = new Group()
  group.add(sphere)
  return {
    group,
    dispose() {
      sphere.geometry.dispose()
      sphere.material.dispose()
      texture.dispose()
    },
  }
}
