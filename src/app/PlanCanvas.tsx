import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { moveSide, openingName, roomName, sideNames, throughWall, type Layout } from '../layout/project.ts'
import { metresPerPixel, writeLength, type Unit } from '../layout/size.ts'
import { snap, type Box, type Line } from '../plan/findRoom.ts'
import type { Plan } from '../plan/openPlan.ts'
import type { Stage } from './CheckStep.tsx'

interface Props {
  plan: Plan
  name: string
  layout: Layout
  /** What's being checked. Without it the plan is only shown. */
  stage?: Stage
  unit: Unit
  /** The room or opening whose edges can be moved. */
  selected?: number
  /** The one to point out while the pointer is on it in the list. */
  pointed?: number
  /** Called with a spot in picture pixels, and how far off a fingertip may be. */
  onTap: (x: number, y: number, reach: number) => void
  onReshape: (id: number, box: Box) => void
}

/** An edge that the pointer holds. Which one it is, and the lines it can snap to, follow once the drag has begun. */
interface Held {
  start: [number, number]
  sides: number[]
  side?: number
  lines: Line[]
  asked?: Promise<void>
}

/** The room or opening being shaped: which of its sides move, and how far they can go. */
interface Chosen {
  id: number
  box: Box
  label: string
  approved: boolean
  sides: number[]
  limits: Box
  smallest: number
  snaps: boolean
}

export const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

const shape = ([left, top, right, bottom]: Box) => ({ x: left, y: top, width: right - left, height: bottom - top })

export function PlanCanvas({ plan, name, layout, stage, unit, selected, pointed, onTap, onReshape }: Props) {
  const { width, height } = plan
  const size = Math.max(width, height)
  const sheet = useRef<HTMLDivElement>(null)
  const [cross, setCross] = useState<[number, number] | null>(null)
  const [moving, setMoving] = useState<Box>() // the chosen box while one of its edges is being dragged
  const grab = useRef<Held>(null)
  const [earlier] = useState(() => new Set(layout.rooms.map(({ id }) => id))) // only newly found rooms grow into place

  const chosen = ((): Chosen | undefined => {
    if (stage === 'Rooms') {
      const room = layout.rooms.find(({ id }) => id === selected)
      const free = { sides: [0, 1, 2, 3], limits: [0, 0, width, height] satisfies Box, smallest: size / 50, snaps: true }
      return room && { ...room, ...free, label: roomName(room) }
    }
    const opening = stage === 'Doors and windows' && layout.openings.find(({ id }) => id === selected)
    if (!opening) return
    const { box, room } = throughWall(layout, opening)
    const { kind, place } = openingName(layout, opening)
    const along = { sides: opening.side % 2 ? [0, 2] : [1, 3], limits: room.box, smallest: size / 100, snaps: false }
    return { ...opening, ...along, box, label: `${kind}, ${place}` }
  })()
  const current = moving ?? chosen?.box
  const rooms = layout.rooms.map((room) => (moving && stage === 'Rooms' && room.id === selected ? { ...room, box: moving } : room))

  const spot = (event: MouseEvent): [number, number] => {
    const { left, top, width: across, height: down } = sheet.current!.getBoundingClientRect()
    return [((event.clientX - left) / across) * width, ((event.clientY - top) / down) * height]
  }
  const screenPixel = () => width / sheet.current!.clientWidth
  const tap = ([x, y]: [number, number]) => onTap(x, y, 14 * screenPixel())

  const moveCross = (event: KeyboardEvent) => {
    const [x, y] = cross ?? [width / 2, height / 2]
    if (event.key === 'Enter' || event.key === ' ') tap([x, y])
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
    const within = under.map((one) => chosen!.sides[handles.indexOf(one)]).filter((side) => side !== undefined)
    grab.current = { start: spot(event), sides: within, lines: [] }
  }

  /** The chosen box with the held edge under the pointer, or on a drawn line close by. Nothing while it could still be a tap. */
  const follow = (held: Held, event: PointerEvent, { box, limits, smallest, snaps }: Chosen) => {
    const [x, y] = spot(event)
    const moved = [x - held.start[0], y - held.start[1]]
    if (held.side === undefined) {
      if (Math.hypot(...moved) < 4 * screenPixel()) return
      // Near a corner or in a tiny room two edges are in reach, and the direction of the drag tells which one is meant.
      const upright = Math.abs(moved[1]) > Math.abs(moved[0])
      held.side = held.sides.find((side) => (side % 2 === 1) === upright) ?? held.sides[0]
      if (snaps) {
        held.asked = plan.findLines(box, held.side).then((lines) => void (held.lines = lines), () => {}) // without lines it just doesn't snap
      }
    }
    const at = box[held.side] + moved[held.side % 2]
    return moveSide(box, held.side, snap(held.lines, at, 12 * screenPixel()), limits, smallest)
  }

  const endDrag = () => {
    grab.current = null
    setMoving(undefined)
  }

  const drop = async (event: PointerEvent, one: Chosen) => {
    const held = grab.current
    grab.current = null
    if (!held) return
    follow(held, event, one)
    await held.asked // a quick drag can end before the lines are known
    const box = follow(held, event, one)
    if (!box) tap(spot(event)) // a tap beside an edge means the same as anywhere else
    else if (box.some((at, side) => at !== one.box[side])) onReshape(one.id, box)
    endDrag()
  }

  const nudge = (event: KeyboardEvent, { id, box, limits, smallest }: Chosen, side: number) => {
    const direction = arrows[event.key]?.[side % 2]
    if (!direction) return
    event.preventDefault()
    const step = Math.max(1, size / (event.shiftKey ? 60 : 500))
    onReshape(id, moveSide(box, side, box[side] + direction * step, limits, smallest))
  }

  /** Where a box sits on the sheet, whatever size the sheet has on the screen. */
  const place = ([left, top, right, bottom]: Box): CSSProperties => ({
    left: `${(left / width) * 100}%`,
    top: `${(top / height) * 100}%`,
    width: `${((right - left) / width) * 100}%`,
    height: `${((bottom - top) / height) * 100}%`,
  })

  const state = (id: number, approved: boolean, opening = false) => {
    const here = stage && opening === (stage === 'Doors and windows')
    return [approved && 'approved', here && (pointed ?? selected) === id && 'selected', here && moving && id === selected && 'moving']
  }

  return (
    <div ref={sheet} className={`sheet${stage === 'Doors and windows' ? ' openings' : ''}`} style={{ '--ratio': width / height } as CSSProperties}>
      <img src={plan.url} alt={`Floor plan: ${name}`} />
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {rooms.map(({ id, box, tap, approved }) => (
          <g
            key={id}
            className={['room', !earlier.has(id) && 'new', ...state(id, approved)].filter(Boolean).join(' ')}
            style={{ transformOrigin: `${tap[0]}px ${tap[1]}px` }}
          >
            <rect className="halo" {...shape(box)} />
            <rect className="edge" {...shape(box)} />
          </g>
        ))}
        {layout.openings.map((opening) => {
          const mine = stage === 'Doors and windows' && opening.id === selected
          const box = (mine && moving) || throughWall(layout, opening).box
          const [left, top, right, bottom] = box
          const flat = opening.side % 2 === 1
          const symbol = {
            door: `M${left} ${bottom}L${right} ${top}`,
            window: flat ? `M${left} ${(top + bottom) / 2}H${right}` : `M${(left + right) / 2} ${top}V${bottom}`,
            gap: '',
          }[opening.kind]
          return (
            <g key={opening.id} className={['opening', ...state(opening.id, opening.approved, true)].filter(Boolean).join(' ')}>
              <rect className="edge" {...shape(box)} />
              <path className="edge" d={symbol} />
            </g>
          )
        })}
        {stage && cross && <path className="cross" d={`M0 ${cross[1]}H${width}M${cross[0]} 0V${height}`} />}
      </svg>
      {rooms.map(({ id, box, approved, name }) => (
        <span
          key={id}
          className={`tag${approved ? ' approved' : ''}`}
          style={{ ...place(box), width: undefined, height: undefined }}
          aria-hidden="true"
        >
          {stage === 'Size' && (pointed ?? selected) === id
            ? [box[2] - box[0], box[3] - box[1]].map((pixels) => writeLength(pixels * metresPerPixel(layout), unit)).join(' × ')
            : stage === 'Doors and windows' && name
              ? name
              : id}
        </span>
      ))}
      {stage && (
        <div
          className="target"
          role="application"
          tabIndex={0}
          aria-label={`Floor plan. Move the crosshair with the arrow keys, then press Enter ${
            {
              Rooms: 'to find the room there. Tab moves on to the edges of the chosen room.',
              'Doors and windows': 'on a wall to choose or add an opening. Tab moves on to its ends.',
              Size: 'to choose the room there.',
            }[stage]
          }`}
          onClick={(event) => tap(spot(event))}
          onPointerMove={(event) => setCross(spot(event))}
          onPointerLeave={() => setCross(null)}
          onFocus={(event) => event.currentTarget.matches(':focus-visible') && setCross((at) => at ?? [width / 2, height / 2])}
          onBlur={() => setCross(null)}
          onKeyDown={moveCross}
        />
      )}
      {chosen && current && (
        <div className={`edges${chosen.approved ? ' approved' : ''}${chosen.snaps ? '' : ' ends'}`} style={place(current)}>
          {chosen.sides.map((side) => {
            const share = Math.round((current[side] / (side % 2 ? height : width)) * 1000) / 10
            return (
              <div
                key={side}
                className={`handle ${sideNames[side]}`}
                role="slider"
                tabIndex={0}
                aria-label={`${chosen.label}, ${sideNames[side]} edge`}
                aria-orientation={side % 2 ? 'vertical' : 'horizontal'}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={share}
                aria-valuetext={`${share}% ${side % 2 ? 'down' : 'across'} the plan`}
                onPointerDown={startDrag}
                onPointerMove={(event) => grab.current && setMoving(follow(grab.current, event, chosen))}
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
