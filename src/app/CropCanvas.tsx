import { useRef, type CSSProperties, type PointerEvent } from 'react'
import type { Plan } from '../plan/openPlan.ts'
import { isPage, type Corner } from '../plan/straighten.ts'
import { arrows } from './PlanCanvas.tsx'

interface Props {
  plan: Plan
  corners: Corner[]
  onMove: (corners: Corner[]) => void
}

const names = ['Top left', 'Top right', 'Bottom right', 'Bottom left'] // in the order of wholePicture

/** The plan with four corners to drag. What lies outside them is cut off. */
export function CropCanvas({ plan, corners, onMove }: Props) {
  const sheet = useRef<HTMLDivElement>(null)
  const held = useRef<Corner>(null) // from the pointer to the middle of the corner it holds

  const move = (index: number, [x, y]: Corner) => {
    const kept = (share: number) => Math.min(1, Math.max(0, share))
    const next = corners.map((corner, i): Corner => (i === index ? [kept(x), kept(y)] : corner))
    if (isPage(next)) onMove(next)
  }
  const spot = (event: PointerEvent): Corner => {
    const { left, top, width, height } = sheet.current!.getBoundingClientRect()
    return [(event.clientX - left) / width, (event.clientY - top) / height]
  }

  const path = corners.map(([x, y]) => `${x * plan.width} ${y * plan.height}`).join('L')
  return (
    <div ref={sheet} className="sheet" style={{ '--ratio': plan.width / plan.height } as CSSProperties}>
      <img src={plan.url} alt="The picture being cropped" />
      <svg viewBox={`0 0 ${plan.width} ${plan.height}`} aria-hidden="true">
        <path className="outside" fillRule="evenodd" d={`M0 0H${plan.width}V${plan.height}H0ZM${path}Z`} />
        <path className="outline" d={`M${path}Z`} />
      </svg>
      {corners.map((corner, index) => (
        <button
          key={index}
          type="button"
          className="corner"
          style={{ left: `${corner[0] * 100}%`, top: `${corner[1] * 100}%` }}
          aria-label={`${names[index]} corner, ${Math.round(corner[0] * 100)}% across and ${Math.round(corner[1] * 100)}% down. Move it with the arrow keys.`}
          onPointerDown={(event) => {
            const [x, y] = spot(event)
            held.current = [corner[0] - x, corner[1] - y]
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            if (!held.current) return
            const [x, y] = spot(event)
            move(index, [x + held.current[0], y + held.current[1]])
          }}
          onPointerUp={() => (held.current = null)}
          onPointerCancel={() => (held.current = null)}
          onKeyDown={(event) => {
            const direction = arrows[event.key]
            if (!direction) return
            event.preventDefault()
            const step = event.shiftKey ? 0.05 : 0.005
            move(index, [corner[0] + direction[0] * step, corner[1] + direction[1] * step])
          }}
        />
      ))}
    </div>
  )
}
