import { useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import type { Room } from '../layout/project.ts'
import type { Plan } from '../plan/openPlan.ts'

interface Props {
  plan: Plan
  rooms: Room[]
  selected?: number
  /** Called with a spot in picture pixels. Without it the plan is only shown. */
  onTap?: (x: number, y: number) => void
}

const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

export function PlanCanvas({ plan, rooms, selected, onTap }: Props) {
  const [cross, setCross] = useState<[number, number] | null>(null)
  const { width, height } = plan

  const spot = (event: MouseEvent): [number, number] => {
    const sheet = event.currentTarget.getBoundingClientRect()
    return [((event.clientX - sheet.left) / sheet.width) * width, ((event.clientY - sheet.top) / sheet.height) * height]
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const [x, y] = cross ?? [width / 2, height / 2]
    if (event.key === 'Enter' || event.key === ' ') onTap?.(x, y)
    else if (arrows[event.key]) {
      const step = Math.max(width, height) / (event.shiftKey ? 15 : 60)
      const [dx, dy] = arrows[event.key]
      setCross([Math.min(width, Math.max(0, x + dx * step)), Math.min(height, Math.max(0, y + dy * step))])
    } else return
    event.preventDefault() // arrow keys and the space bar would scroll the page
  }

  return (
    <div className="sheet" style={{ '--ratio': width / height } as CSSProperties}>
      <img src={plan.url} alt={`Floor plan: ${plan.name}`} />
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {rooms.map(({ id, box: [left, top, right, bottom], tap, approved }) => {
          const shape = { x: left, y: top, width: right - left, height: bottom - top }
          return (
            <g
              key={id}
              className={`room${approved ? ' approved' : ''}${selected === id ? ' selected' : ''}`}
              style={{ transformOrigin: `${tap[0]}px ${tap[1]}px` }}
            >
              <rect className="halo" {...shape} />
              <rect className="edge" {...shape} />
            </g>
          )
        })}
        {onTap && cross && <path className="cross" d={`M0 ${cross[1]}H${width}M${cross[0]} 0V${height}`} />}
      </svg>
      {rooms.map(({ id, box, approved }) => (
        <span
          key={id}
          className={`tag${approved ? ' approved' : ''}`}
          style={{ left: `${(box[0] / width) * 100}%`, top: `${(box[1] / height) * 100}%` }}
          aria-hidden="true"
        >
          {id}
        </span>
      ))}
      {onTap && (
        <div
          className="target"
          role="application"
          tabIndex={0}
          aria-label="Floor plan. Move the crosshair with the arrow keys, then press Enter to find the room there."
          onClick={(event) => onTap(...spot(event))}
          onPointerMove={(event) => setCross(spot(event))}
          onPointerLeave={() => setCross(null)}
          onFocus={(event) => event.currentTarget.matches(':focus-visible') && setCross((at) => at ?? [width / 2, height / 2])}
          onBlur={() => setCross(null)}
          onKeyDown={onKeyDown}
        />
      )}
    </div>
  )
}
