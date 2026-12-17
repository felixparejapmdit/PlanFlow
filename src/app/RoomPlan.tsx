import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { Plan } from '../plan/openPlan.ts'
import { movePiece, names, spaceOf, type Piece } from '../scene/furniture.ts'
import { toPicture, type House } from '../scene/house.ts'
import { arrows } from './PlanCanvas.tsx'

interface Props {
  plan: Plan
  house: House
  room: number
  pieces: Piece[]
  chosen?: Piece
  onChoose: (piece?: Piece) => void
  onMove: (piece: Piece, to: [x: number, z: number]) => void
}

const air = 0.45 // metres of plan around the room, so its doors and windows are in sight

/** One room of the plan from above, with its furniture. Pieces are dragged, or moved with the arrow keys. */
export function RoomPlan({ plan, house, room, pieces, chosen, onChoose, onMove }: Props) {
  const sheet = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<{ piece: Piece; from: [number, number]; to: [number, number]; moved: boolean }>()
  const { name, box } = house.spaces[room]
  const size: [number, number] = [box[2] - box[0], box[3] - box[1]]
  const [wide, deep] = size.map((long) => long + 2 * air)
  const [left, top] = toPicture(house, [box[0] - air, box[1] - air])
  const share = (part: number, whole: number) => `${(part / whole) * 100}%`

  /** A spot on the screen in metres from the middle of the room. */
  const spot = ({ clientX, clientY }: PointerEvent): [number, number] => {
    const { left, top, width, height } = sheet.current!.getBoundingClientRect()
    return [((clientX - left) / width - 0.5) * wide, ((clientY - top) / height - 0.5) * deep]
  }
  const shown = held?.moved ? movePiece(pieces, held.piece, held.to, size) : pieces
  const standing = shown.flatMap((piece, i) => (piece.y || !names[piece.model] ? [] : [{ piece, own: pieces[i], space: spaceOf(piece) }]))
  standing.sort((a, b) => a.space[4] - b.space[4]) // rugs lie under the rest

  return (
    <div
      ref={sheet}
      className="sheet map room-plan"
      style={{ '--ratio': wide / deep } as CSSProperties}
      onPointerDown={(event) => {
        // Small pieces are hard to hit and can lie on a rug, so the smallest piece within reach is meant.
        const [x, z] = spot(event)
        const reach = (12 / sheet.current!.clientWidth) * wide
        const [hit] = standing
          .filter(({ space: [a, , b, c, , d] }) => x > a - reach && x < c + reach && z > b - reach && z < d + reach)
          .sort((one, two) => (one.space[3] - one.space[0]) * (one.space[5] - one.space[2]) - (two.space[3] - two.space[0]) * (two.space[5] - two.space[2]))
        onChoose(hit?.own)
        if (!hit) return
        event.currentTarget.setPointerCapture(event.pointerId)
        setHeld({ piece: hit.own, from: [x - hit.own.x, z - hit.own.z], to: [hit.own.x, hit.own.z], moved: false })
      }}
      onPointerMove={(event) => {
        if (!held) return
        const at = spot(event)
        const to: [number, number] = [at[0] - held.from[0], at[1] - held.from[1]]
        const far = (Math.hypot(to[0] - held.piece.x, to[1] - held.piece.z) / wide) * sheet.current!.clientWidth
        if (held.moved || far > 4) setHeld({ ...held, to, moved: true })
      }}
      onPointerUp={() => {
        if (held?.moved) onMove(held.piece, held.to)
        setHeld(undefined)
      }}
      onPointerCancel={() => setHeld(undefined)}
    >
      <img
        src={plan.url}
        alt={`The plan of ${name}`}
        draggable={false}
        style={{
          width: share(plan.width * house.scale, wide),
          height: share(plan.height * house.scale, deep),
          left: share(-left * house.scale, wide),
          top: share(-top * house.scale, deep),
        }}
      />
      <div className="floor" style={{ inset: `${share(air, deep)} ${share(air, wide)}` }} />
      {standing.map(({ piece, own, space }) => (
        <button
          key={pieces.indexOf(own)}
          type="button"
          className={`piece${piece.model.startsWith('rug') ? ' flat' : ''}`}
          data-back={['top', 'left', 'bottom', 'right'][piece.turn]}
          aria-pressed={own === chosen}
          aria-label={`${names[piece.model]}. Move it with the arrow keys.`}
          title={names[piece.model]}
          style={{
            left: share(space[0] + wide / 2, wide),
            top: share(space[2] + deep / 2, deep),
            width: share(space[3] - space[0], wide),
            height: share(space[5] - space[2], deep),
          }}
          onClick={(event) => event.detail || onChoose(own)} // from the keyboard
          onKeyDown={(event) => {
            const way = arrows[event.key]
            if (!way) return
            event.preventDefault()
            onMove(own, [own.x + way[0] * 0.1, own.z + way[1] * 0.1])
          }}
        />
      ))}
    </div>
  )
}
