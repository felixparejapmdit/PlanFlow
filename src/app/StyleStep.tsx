import { useEffect, useRef, useState, type ReactNode } from 'react'
import { saveFile } from '../export/save.ts'
import { label, loadFonts, makeSheet, shapes, type Shape } from '../export/sheet.ts'
import type { Layout, Project } from '../layout/project.ts'
import type { Plan } from '../plan/openPlan.ts'
import { addPiece, centimetres, movePiece, names, removePiece, type Model, type Piece } from '../scene/furniture.ts'
import { isIn, type House } from '../scene/house.ts'
import { looks, type Look } from '../scene/looks.ts'
import type { Paper } from '../scene/stage.ts'
import type { Home, Moment, View } from '../scene/view.ts'
import { useRemembered } from '../storage/useRemembered.ts'
import { HouseCanvas } from './HouseView.tsx'
import { arrows } from './PlanCanvas.tsx'
import { RoomPlan } from './RoomPlan.tsx'
import { useMoment } from './useHouse.ts'

interface Props {
  project: Project
  plan: Plan
  home: Home
  look: Look
  view: View
  paper: Paper
  onLayout: (part: Partial<Layout>, message: string) => void
  onNext: () => void
  children: ReactNode
}

const models = Object.keys(names) as Model[]

/** The rooms as pictures: in three styles, side by side, and with furniture that can be moved. */
export function StyleStep({ project: { name, layout, message }, plan, home, look, view, paper, onLayout, onNext, children }: Props) {
  const { house, furniture } = home
  const { spaces } = house
  const moment = useMoment(view)
  const ready = moment.house === house
  const [room, setRoom] = useState(() => {
    const size = spaces.map(({ box }) => (box[2] - box[0]) * (box[3] - box[1]))
    return size.indexOf(Math.max(...size))
  })
  const [otherId, setOtherId] = useState('')
  const [chosen, setChosen] = useState<Piece>()
  const [model, setModel] = useState<Model>('armchair')
  const [shapeId, setShapeId] = useRemembered<Shape['id']>('shape', 'upright')
  const [note, setNote] = useState<{ text: string; about?: string }>() // about the last picture, until something else happens
  const other = looks.find(({ id }) => id === otherId && id !== look.id)
  const { id, box } = spaces[room]
  const pieces = furniture[room]

  // Whoever walks on into another room sees that one from then on.
  const here = moment.pose ? spaces.findIndex(({ box }) => isIn(box, moment.pose![0], moment.pose![1])) : -1
  if (ready && moment.place === 'inside' && here >= 0 && here !== room) {
    setRoom(here)
    setChosen(undefined)
  }
  useEffect(() => {
    if (ready) view.visit(here >= 0 ? here : room)
  }, [ready])
  useEffect(() => {
    view.compare(other)
    return () => view.compare()
  }, [view, other])

  const refurnish = (next: Piece[], text: string, mark?: Piece) => {
    setChosen(mark)
    if (next !== pieces) onLayout({ furniture: { ...layout.furniture, [id]: next } }, text)
  }
  /** Moves or turns a piece, which makes a new one of it. */
  const change = (piece: Piece, [x, z]: [number, number], quarters = 0) => {
    const next = movePiece(pieces, piece, [centimetres(x), centimetres(z)], [box[2] - box[0], box[3] - box[1]], quarters)
    refurnish(next, `${names[piece.model]} ${quarters ? 'turned' : 'moved'}.`, next[pieces.indexOf(piece)])
  }

  const save = async () => {
    await loadFonts()
    const sheet = document.createElement('canvas')
    const shape = shapes.find(({ id }) => id === shapeId) ?? shapes[0]
    const { photo, draw } = makeSheet(sheet, shape, 2, house, paper, name)
    view.snap([undefined], ...photo, (picture, pose) => draw(picture, 1, pose))
    const file = await new Promise<Blob | null>((done) => sheet.toBlob(done, 'image/jpeg', 0.95))
    if (file) saveFile(file, `${name}, ${spaces[room].name}.jpg`)
    setNote({ text: file ? `Picture saved, with the plan and the words “${label}”.` : "The picture couldn't be made. Close other tabs and try again.", about: message })
  }

  return (
    <>
      <div className="canvas">
        <HouseCanvas view={view} />
        <p role="status" className="lighting">
          {moment.lighting && <span>Working out the daylight</span>}
        </p>
        {other && <Divider view={view} left={look.name} right={other.name} />}
        <div className="player">
          <select aria-label="Compare styles" value={other?.id ?? ''} onChange={(event) => setOtherId(event.target.value)}>
            <option value="">One style</option>
            {looks.filter((one) => one !== look).map((one) => (
              <option key={one.id} value={one.id}>
                Next to {one.name}
              </option>
            ))}
          </select>
          <select aria-label="Shape of the picture" value={shapeId} onChange={(event) => setShapeId(event.target.value as Shape['id'])}>
            {shapes.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
          <button type="button" className="button" disabled={moment.lighting} onClick={save}>
            Save picture
          </button>
        </div>
        {children}
      </div>

      <section className="panel">
        <h1>Style and furnish the rooms</h1>
        <p>Drag the picture to look around, or tap the floor to walk there.</p>
        <fieldset>
          <legend>Style</legend>
          <div className="stages">
            {looks.map((one) => (
              <button key={one.id} type="button" aria-pressed={one === look} onClick={() => onLayout({ look: one.id }, `${one.name} style.`)}>
                {one.name}
              </button>
            ))}
          </div>
        </fieldset>
        <Gallery view={view} house={house} shown={moment.shown} room={room} />
        <div className="furnish">
          <div className="title">
            <h2>Furniture in {spaces[room].name}</h2>
            {layout.furniture?.[id] && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  const { [id]: _, ...others } = layout.furniture!
                  setChosen(undefined)
                  onLayout({ furniture: others }, `PlanFlow furnished ${spaces[room].name} again.`)
                }}
              >
                Start over
              </button>
            )}
          </div>
          <RoomPlan plan={plan} house={house} room={room} pieces={pieces} chosen={chosen} onChoose={setChosen} onMove={change} />
          {chosen && pieces.includes(chosen) ? (
            <div className="pair">
              <p>{names[chosen.model]}</p>
              <button type="button" className="button" onClick={() => change(chosen, [chosen.x, chosen.z], 1)}>
                Turn
              </button>
              <button type="button" className="button" onClick={() => refurnish(removePiece(pieces, chosen), `${names[chosen.model]} removed.`)}>
                Remove
              </button>
            </div>
          ) : (
            <p>Drag a piece to move it, or tap it to turn or remove it.</p>
          )}
          <div className="pair">
            <select aria-label="Piece to add" value={model} onChange={(event) => setModel(event.target.value as Model)}>
              {models.map((one) => (
                <option key={one} value={one}>
                  {names[one]}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="button"
              onClick={() => {
                const next = addPiece(pieces, model, [box[2] - box[0], box[3] - box[1]])
                refurnish(next, `${names[model]} added.`, next.at(-1))
              }}
            >
              Add
            </button>
          </div>
        </div>
        <p role="status">{note && note.about === message ? note.text : message}</p>
        <button type="button" className="button main" onClick={onNext}>
          Save the walk as a video
        </button>
      </section>
    </>
  )
}

/** Every room from its best side. A picture is drawn again when its room has changed. */
function Gallery({ view, house, shown, room }: { view: View; house: House; shown: Moment['shown']; room: number }) {
  const list = useRef<HTMLUListElement>(null)
  const drawn = useRef<Moment['shown']>(undefined)
  useEffect(() => {
    if (shown?.home.house !== house) return
    const old = drawn.current?.look === shown.look ? drawn.current : undefined
    const changed = shown.home.furniture.flatMap((pieces, i) => (pieces === old?.home.furniture[i] ? [] : [i]))
    drawn.current = shown
    const canvases = list.current!.querySelectorAll('canvas')
    view.snap(changed, 300, 200, (picture, _, i) => canvases[i!].getContext('2d')!.drawImage(picture, 0, 0))
  }, [shown, house])
  return (
    <ul className="gallery" ref={list}>
      {house.spaces.map(({ id, name }, i) => (
        <li key={id}>
          <button type="button" aria-pressed={i === room} onClick={() => view.visit(i)}>
            <canvas width="300" height="200" />
            {name}
          </button>
        </li>
      ))}
    </ul>
  )
}

/** The line between two styles. */
function Divider({ view, left, right }: { view: View; left: string; right: string }) {
  const [at, setAt] = useState(50)
  const line = useRef<HTMLDivElement>(null)
  const move = (to: number) => setAt(Math.max(0, Math.min(100, to)))
  useEffect(() => view.divide(at / 100), [view, at])
  return (
    <>
      <p className="side" aria-hidden="true">
        {left}
      </p>
      <p className="side right" aria-hidden="true">
        {right}
      </p>
      <div
        ref={line}
        className="divider"
        role="slider"
        tabIndex={0}
        aria-label={`${left} to the left of this line, ${right} to the right`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(at)}
        style={{ left: `${at}%` }}
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
          const { left, width } = line.current!.parentElement!.getBoundingClientRect()
          move(((event.clientX - left) / width) * 100)
        }}
        onKeyDown={(event) => {
          const way = arrows[event.key]
          if (!way) return
          event.preventDefault()
          move(at + (way[0] - way[1]) * 5)
        }}
      />
    </>
  )
}
