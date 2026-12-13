import type { MountLesson } from '../../lesson-contract'
import { illuminationAt } from './model'
import settings from './lesson.json'
import './view.css'

const svg = 'http://www.w3.org/2000/svg'
const initialAngle = settings.controls[0].default as number
const initialCompare = settings.controls[1].default as boolean

export const mountLesson: MountLesson = (viewport, output) => {
  const figure = document.createElementNS(svg, 'svg')
  figure.setAttribute('viewBox', '0 0 540 340')
  figure.setAttribute('role', 'img')
  figure.setAttribute('aria-label', '同一束平行光斜照水平地面的剖面。當前數值見觀察資訊。')
  figure.classList.add('sun-diagram')
  viewport.append(figure)
  let altitude = initialAngle
  let compare = initialCompare

  function draw() {
    const { angle, intensity, footprint } = illuminationAt(altitude)
    const y = 232
    const center = 337
    const length = 184
    const halfWidth = 27
    const left = center - halfWidth * footprint
    const right = center + halfWidth * footprint
    const dx = length * Math.cos(angle)
    const dy = length * Math.sin(angle)
    const top = y - dy
    const arcX = center - 42 * Math.cos(angle)
    const arcY = y - 42 * Math.sin(angle)
    const percent = Math.round(intensity * 100)
    const rays = [-1, -.5, 0, .5, 1].map(fraction => {
      const x = center + fraction * halfWidth * footprint
      return `<path d="M${x - dx} ${top}L${x} ${y - 1}" marker-end="url(#sun-ray-arrow)"/>`
    }).join('')
    figure.innerHTML = `
      <defs>
        <marker id="sun-ray-arrow" markerWidth="6" markerHeight="6" refX="6" refY="3" orient="auto">
          <path d="M0 0L6 3 0 6z" fill="var(--target)"/>
        </marker>
      </defs>
      <path d="M26 ${y}H514V263H26z" fill="#1a3749"/>
      <path d="M26 ${y}H514" stroke="var(--reference)" opacity=".75" stroke-width="1.5"/>
      <path d="M${left - dx} ${top}H${right - dx}L${right} ${y}H${left}z" fill="var(--target)" opacity=".14"/>
      <g fill="none" stroke="var(--target)" stroke-width="1.8">${rays}</g>
      <path d="M${center - 42} ${y} A42 42 0 0 1 ${arcX} ${arcY}" fill="none" stroke="var(--reference)" stroke-width="1.5"/>
      <text x="${center - 56}" y="${y - 15}" text-anchor="end" fill="var(--reference)">${altitude}°</text>
      <path d="M${left} ${y}H${right}" stroke="var(--target)" stroke-width="5"/>
      ${compare ? `<path d="M${center - halfWidth} ${y + 10}h${halfWidth * 2}" stroke="var(--reference)" stroke-dasharray="5 4" stroke-width="2"/>` : ''}
      <text x="36" y="38" fill="var(--target)">平行光束</text>
      <text x="501" y="${y + 19}" text-anchor="end" fill="var(--reference)">水平地面</text>
      <text x="36" y="290" class="sun-label">受光面積　${footprint.toFixed(2)} 倍</text>
      <text x="36" y="317" class="sun-label">單位面積受光強度　${percent}%</text>
      <rect x="316" y="304" width="178" height="12" fill="#375467" stroke="#7599aa"/>
      <rect x="316" y="304" width="${178 * intensity}" height="12" fill="var(--target)"/>
    `
    output.control('altitude', { value: altitude })
    output.control('compare', { value: compare })
    output.summary(`高度角 ${altitude}°｜受光面積為直射的 ${footprint.toFixed(2)} 倍，單位面積受光強度為直射的 ${percent}%。`)
  }

  output.view('水平地面｜側面剖面')
  draw()
  return {
    handleControl(id, value) {
      const previousCompare = compare
      if (id === 'altitude' && typeof value === 'number') altitude = value
      if (id === 'compare' && typeof value === 'boolean') compare = value
      draw()
      if (id === 'altitude' && altitude <= 45) output.guideEvent?.('lower-angle')
      if (id === 'compare' && compare !== previousCompare) output.guideEvent?.('compare')
    },
    reset() {
      altitude = initialAngle
      compare = initialCompare
      draw()
    },
    dispose() { figure.remove() },
  }
}
