import {
  Camera, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
  type PerspectiveCamera, type Vector3, type WebGLRenderer,
} from 'three'

export const initialSurfaceFov = 69
export const minSurfaceFov = 44
export const maxSurfaceFov = 82
const radians = Math.PI / 180

export function cameraLens(fov: number, aspect: number, surface: number) {
  // Move the projection point back from the eye as the camera approaches the
  // surface. At zero offset this is ordinary rectilinear perspective.
  const bend = .4 * surface
  const halfAngle = fov * radians / 2
  const halfHeight = Math.sin(halfAngle) / (Math.cos(halfAngle) + bend)
  const corner = halfHeight * Math.hypot(aspect, 1)
  const renderHalfHeight = halfHeight * perspectiveScale(corner ** 2, bend)
  return { bend, halfHeight, renderHalfHeight, renderFov: 2 * Math.atan(renderHalfHeight) / radians }
}

export function projectToLens(point: Vector3, lens: ReturnType<typeof cameraLens>, aspect: number) {
  const scale = 1 / ((-point.z + lens.bend * point.length()) * lens.halfHeight)
  return { x: point.x * scale / aspect, y: point.y * scale }
}

// Invert xy / (forward + bend * length) to get the ray in the pinhole image.
// The WebGL sampling pass uses the same inverse at every pixel.
function perspectiveScale(radiusSquared: number, bend: number) {
  return (1 + bend * Math.sqrt(1 + (1 - bend * bend) * radiusSquared)) /
    (1 - bend * bend * radiusSquared)
}

export function createLensPass(renderer: WebGLRenderer) {
  const target = new WebGLRenderTarget(1, 1, { samples: Math.min(4, renderer.capabilities.maxSamples) })
  const geometry = new PlaneGeometry(2, 2)
  const material = new ShaderMaterial({
    uniforms: {
      image: { value: target.texture },
      halfSize: { value: new Vector2() },
      bend: { value: 0 },
      renderHalfHeight: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 screen;
      void main() {
        screen = position.xy;
        gl_Position = vec4(screen, 0., 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D image;
      uniform vec2 halfSize;
      uniform float bend;
      uniform float renderHalfHeight;
      varying vec2 screen;
      void main() {
        vec2 point = screen * halfSize;
        float r2 = dot(point, point);
        float b2 = bend * bend;
        float scale = (1. + bend * sqrt(1. + (1. - b2) * r2)) / (1. - b2 * r2);
        vec4 pixel = texture2D(image, .5 + .5 * screen * (halfSize.y * scale / renderHalfHeight));
        gl_FragColor = vec4(pixel.rgb / max(pixel.a, .00001), pixel.a);
        #include <colorspace_fragment>
        gl_FragColor.rgb *= pixel.a;
      }
    `,
  })
  const quad = new Mesh(geometry, material)
  quad.frustumCulled = false
  const screen = new Scene().add(quad)
  const screenCamera = new Camera()

  return {
    resize(width: number, height: number) { target.setSize(width, height) },
    render(scene: Scene, camera: PerspectiveCamera, lens: ReturnType<typeof cameraLens>) {
      if (!lens.bend) {
        renderer.render(scene, camera)
        return
      }
      material.uniforms.halfSize.value.set(lens.halfHeight * camera.aspect, lens.halfHeight)
      material.uniforms.bend.value = lens.bend
      material.uniforms.renderHalfHeight.value = lens.renderHalfHeight
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.render(screen, screenCamera)
    },
    dispose() {
      target.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}
