import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { moveSide, type Room } from '../layout/project.ts'
import { snap, type Box, type Line } from '../plan/findRoom.ts'
import type { Plan } from '../plan/openPlan.ts'

interface Props {
  plan: Plan
  name: string
  rooms: Room[]
  /** The room whose edges can be moved. */
  selected?: number
  /** The room to point out while the pointer is on it in the list. */
  pointed?: number
  /** Called with a spot in picture pixels. Without it the plan is only shown. */
  onTap?: (x: number, y: number) => void
  onReshape: (id: number, box: Box) => void
}

const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const sides = ['left', 'top', 'right', 'bottom'] // in the order of Box

export function PlanCanvas({ plan, name, rooms, selected, pointed, onTap, onReshape }: Props) {
  const { width, height } = plan
  const size = Math.max(width, height)
  const sheet = useRef<HTMLDivElement>(null)
  const [cross, setCross] = useState<[number, number] | null>(null)
  const [moving, setMoving] = useState<Box>() // the chosen room while one of its edges is being dragged
  const grab = useRef<{ start: [number, number]; sides: number[]; side?: number; lines: Line[] }>(null)
  const [earlier] = useState(() => new Set(rooms.map(({ id }) => id))) // only newly found rooms grow into place
  const chosen = onTap && rooms.find(({ id }) => id === selected)
  const shown = rooms.map((room) => (room === chosen && moving ? { ...room, box: moving } : room))

  const spot = (event: MouseEvent): [number, number] => {
    const { left, top, width: across, height: down } = sheet.current!.getBoundingClientRect()
    return [((event.clientX - left) / across) * width, ((event.clientY - top) / down) * height]
  }

  const moveCross = (event: KeyboardEvent) => {
    const [x, y] = cross ?? [width / 2, height / 2]
    if (event.key === 'Enter' || event.key === ' ') onTap?.(x, y)
    else if (arrows[event.key]) {
      const step = size / (event.shiftKey ? 15 : 60)
      const [dx, dy] = arrows[event.key]
      setCross([Math.min(width, Math.max(0, x + dx * step)), Math.min(height, Math.max(0, y + dy * step))])
    } else return
    event.preventDefault() // arrow keys and the space bar would scroll the page
  }

  const startDrag = (event: PointerEvent) => {
    if (event.button !== 0) return
    const handle = event.currentTarget
    handle.setPointerCapture(event.pointerId)
    const handles = [...handle.parentElement!.children]
    const under = [handle, ...document.elementsFromPoint(event.clientX, event.clientY)]
    const sides = under.map((one) => handles.indexOf(one)).filter((side) => side >= 0)
    grab.current = { start: spot(event), sides, lines: [] }
  }

  /** The room with the held edge under the pointer, or on a drawn line close by. Nothing while it could still be a tap. */
  const follow = (event: PointerEvent, { box }: Room) => {
    const held = grab.current
    if (!held) return
    const screenPixel = width / sheet.current!.clientWidth
    const [x, y] = spot(event)
    const moved = [x - held.start[0], y - held.start[1]]
    if (held.side === undefined) {
      if (Math.hypot(...moved) < 4 * screenPixel) return
      // Near a corner or in a tiny room two edges are in reach, and the direction of the drag tells which one is meant.
      const upright = Math.abs(moved[1]) > Math.abs(moved[0])
      held.side = held.sides.find((side) => (side % 2 === 1) === upright) ?? held.sides[0]
      plan.findLines(box, held.side).then((lines) => (held.lines = lines), () => {}) // without lines it just doesn't snap
    }
    return moveSide(box, held.side, snap(held.lines, box[held.side] + moved[held.side % 2], 12 * screenPixel), plan)
  }

  const endDrag = () => {
    grab.current = null
    setMoving(undefined)
  }

  const drop = (event: PointerEvent, room: Room) => {
    const box = follow(event, room)
    if (!box && grab.current) onTap?.(...spot(event)) // a tap beside an edge means the same as anywhere else
    if (box?.some((at, side) => at !== room.box[side])) onReshape(room.id, box)
    endDrag()
  }

  const nudge = (event: KeyboardEvent, { id, box }: Room, side: number) => {
    const direction = arrows[event.key]?.[side % 2]
    if (!direction) return
    event.preventDefault()
    onReshape(id, moveSide(box, side, box[side] + direction * Math.max(1, size / (event.shiftKey ? 60 : 500)), plan))
  }

  /** Where a box sits on the sheet, whatever size the sheet has on the screen. */
  const place = ([left, top, right, bottom]: Box): CSSProperties => ({
    left: `${(left / width) * 100}%`,
    top: `${(top / height) * 100}%`,
    width: `${((right - left) / width) * 100}%`,
    height: `${((bottom - top) / height) * 100}%`,
  })

  return (
    <div ref={sheet} className="sheet" style={{ '--ratio': width / height } as CSSProperties}>
      <img src={plan.url} alt={`Floor plan: ${name}`} />
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {shown.map(({ id, box: [left, top, right, bottom], tap, approved }) => {
          const shape = { x: left, y: top, width: right - left, height: bottom - top }
          const state = [
            approved && 'approved',
            onTap && (pointed ?? selected) === id && 'selected',
            moving && id === chosen?.id && 'moving',
            !earlier.has(id) && 'new',
          ]
          return (
            <g
              key={id}
              className={['room', ...state.filter(Boolean)].join(' ')}
              style={{ transformOrigin: `${tap[0]}px ${tap[1]}px` }}
            >
              <rect className="halo" {...shape} />
              <rect className="edge" {...shape} />
            </g>
          )
        })}
        {onTap && cross && <path className="cross" d={`M0 ${cross[1]}H${width}M${cross[0]} 0V${height}`} />}
      </svg>
      {shown.map(({ id, box, approved }) => (
        <span
          key={id}
          className={`tag${approved ? ' approved' : ''}`}
          style={{ ...place(box), width: undefined, height: undefined }}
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
          aria-label="Floor plan. Move the crosshair with the arrow keys, then press Enter to find the room there. Tab moves on to the edges of the chosen room."
          onClick={(event) => onTap(...spot(event))}
          onPointerMove={(event) => setCross(spot(event))}
          onPointerLeave={() => setCross(null)}
          onFocus={(event) => event.currentTarget.matches(':focus-visible') && setCross((at) => at ?? [width / 2, height / 2])}
          onBlur={() => setCross(null)}
          onKeyDown={moveCross}
        />
      )}
      {chosen && (
        <div className={`edges${chosen.approved ? ' approved' : ''}`} style={place(moving ?? chosen.box)}>
          {sides.map((name, side) => {
            const share = Math.round(((moving ?? chosen.box)[side] / (side % 2 ? height : width)) * 1000) / 10
            return (
              <div
                key={name}
                className={`handle ${name}`}
                role="slider"
                tabIndex={0}
                aria-label={`Room ${chosen.id}, ${name} edge`}
                aria-orientation={side % 2 ? 'vertical' : 'horizontal'}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={share}
                aria-valuetext={`${share}% ${side % 2 ? 'down' : 'across'} the plan`}
                onPointerDown={startDrag}
                onPointerMove={(event) => setMoving(follow(event, chosen))}
                onPointerUp={(event) => drop(event, chosen)}
                onPointerCancel={endDrag}
                onTouchEnd={(event) => event.preventDefault()} // a short drag would count as a tap too
                onKeyDown={(event) => nudge(event, chosen, side)}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
