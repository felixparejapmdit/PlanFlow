import { useRef, useState, type CSSProperties } from 'react'
import { roomAt, roomName, type Layout, type Project } from '../layout/project.ts'
import type { Walk } from '../path/route.ts'
import type { Plan } from '../plan/openPlan.ts'
import { toPicture, type House } from '../scene/house.ts'
import type { View } from '../scene/view.ts'
import { arrows } from './PlanCanvas.tsx'
import { useMoment } from './useHouse.ts'

interface Props {
  project: Project
  plan: Plan
  house: House
  walk: Walk
  view: View
  onMove: (index: number, at: [number, number]) => void
  onAdd: (room: number) => void
}

/** The plan with the walk on it. Stops can be dragged, and a tap on a room goes there. */
export function RouteMap({ project, plan, house, walk, view, onMove, onAdd }: Props) {
  const { layout } = project
  const { width, height } = plan
  const sheet = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<{ index: number; at: [number, number]; moved: boolean }>()

  const spot = (event: { clientX: number; clientY: number }): [number, number] => {
    const { left, top, width: across, height: down } = sheet.current!.getBoundingClientRect()
    return [((event.clientX - left) / across) * width, ((event.clientY - top) / down) * height]
  }
  const stops = walk.stops.map((stop) => ({ ...stop, at: toPicture(house, [stop.x, stop.z]) }))
  /** How far apart two spots are on the screen. */
  const apart = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]) * (sheet.current!.clientWidth / width)

  return (
    <div
      ref={sheet}
      className="sheet map"
      style={{ '--ratio': width / height } as CSSProperties}
      onPointerDown={(event) => {
        // Stops can lie so close together that one covers another, so the closest one is meant.
        const from = spot(event)
        const [closest] = stops.sort((a, b) => apart(a.at, from) - apart(b.at, from))
        if (!closest || apart(closest.at, from) > 22) return
        event.currentTarget.setPointerCapture(event.pointerId)
        setHeld({ index: closest.index, at: closest.at, moved: false })
      }}
      onPointerMove={(event) => {
        if (held && (held.moved || apart(spot(event), held.at) > 6)) setHeld({ ...held, at: spot(event), moved: true })
      }}
      onPointerUp={() => {
        if (held?.moved) onMove(held.index, held.at)
        else if (held) view.seek(stops.find(({ index }) => index === held.index)!.frame)
        setHeld(undefined)
      }}
      onPointerCancel={() => setHeld(undefined)}
    >
      <img src={plan.url} alt={`Floor plan with the walk: ${project.name}`} draggable={false} />
      <svg
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden="true"
        onClick={(event) => {
          const room = roomAt(layout, spot(event))
          if (!room) return
          const stop = walk.stops.find((one) => one.room === room.id)
          if (stop) view.seek(stop.frame)
          else onAdd(room.id)
        }}
      >
        <Route house={house} walk={walk} />
        <Camera house={house} view={view} size={width / 22} />
      </svg>
      {stops.map(({ index, room, frame, at: stands }) => {
        const at = held?.index === index ? held.at : stands
        return (
          <button
            key={index}
            type="button"
            className="stop"
            style={{ left: `${(at[0] / width) * 100}%`, top: `${(at[1] / height) * 100}%` }}
            aria-label={`Stop ${index + 1}, ${nameIn(layout, room)}. Press Enter to go there, or move it with the arrow keys.`}
            onClick={(event) => event.detail || view.seek(frame)} // from the keyboard
            onKeyDown={(event) => {
              const way = arrows[event.key]
              if (!way) return
              event.preventDefault()
              onMove(index, [at[0] + (way[0] * 0.2) / house.scale, at[1] + (way[1] * 0.2) / house.scale])
            }}
          >
            <span className="tag">{index + 1}</span>
          </button>
        )
      })}
    </div>
  )
}

export function nameIn({ rooms }: Layout, id: number) {
  const room = rooms.find((one) => one.id === id)
  return room ? roomName(room) : ''
}

function Route({ house, walk }: { house: House; walk: Walk }) {
  const points = walk.line.map((at) => toPicture(house, at).map(Math.round).join()).join(' ')
  return (
    <>
      <polyline className="halo" points={points} />
      <polyline className="route" points={points} />
    </>
  )
}

/** Where the camera is, and which way it looks. */
function Camera({ house, view, size }: { house: House; view: View; size: number }) {
  const { pose } = useMoment(view)
  if (!pose) return null
  const [x, y] = toPicture(house, [pose[0], pose[1]])
  const side = (turn: number) => `${x + Math.sin(pose[2] + turn) * size * 1.6} ${y + Math.cos(pose[2] + turn) * size * 1.6}`
  return (
    <g className="camera">
      <path d={`M${x} ${y}L${side(0.5)}L${side(-0.5)}Z`} />
      <circle cx={x} cy={y} r={size / 3} />
    </g>
  )
}
