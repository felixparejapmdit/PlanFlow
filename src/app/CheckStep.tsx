import { useEffect, useRef, type ReactNode } from 'react'
import { metresPerPixel, readLength, writeLength, type Unit } from '../layout/size.ts'
import { openingName, removeRoom, roomName, type Layout, type Opening, type Project, type Room } from '../layout/project.ts'
import { Field } from './Field.tsx'
import { Icon } from './Icon.tsx'

export const stages = ['Rooms', 'Doors and windows', 'Size'] as const
export type Stage = (typeof stages)[number]

interface Props {
  project: Project
  stage: Stage
  unit: Unit
  saving: boolean
  onStage: (stage: Stage) => void
  onUnit: (unit: Unit) => void
  onPoint: (id?: number) => void
  onSelect: (id: number) => void
  onRooms: (part: (room: Room) => Partial<Room>) => void
  onOpenings: (part: (opening: Opening) => Partial<Opening>) => void
  onLayout: (part: (layout: Layout) => Partial<Layout> | undefined, message?: string) => void
  onDraw?: () => void
  onNext: () => void
}

const usualNames = ['Living room', 'Dining room', 'Kitchen', 'Bedroom', 'Bathroom', 'Hall', 'Entrance', 'Office', 'Closet', 'Pantry', 'Laundry', 'Porch', 'Garage']

export function CheckStep({ project, stage, unit, saving, onStage, onUnit, onPoint, onSelect, onRooms, onOpenings, onLayout, onDraw, onNext }: Props) {
  const { layout, selected, message, missed } = project
  const { rooms, openings } = layout

  /** One line in a list. Pointing at it, or moving into it, shows which spot on the plan it's about. */
  const row = ({ id, approved }: Room | Opening, name: string, confirm: string, details: ReactNode, onApprove: () => void, onRemove: () => void) => (
    <Row key={id} selected={selected === id} onPoint={() => onPoint(id)} onSelect={() => selected !== id && onSelect(id)}>
      {details}
      <label>
        <input type="checkbox" checked={approved} onChange={onApprove} />
        {confirm}
        <span className="hidden"> for {name}</span>
      </label>
      <button type="button" className="quiet" onClick={onRemove} aria-label={`Remove ${name}`}>
        <Icon name="remove" />
      </button>
    </Row>
  )

  const title = (one: string, many: string, items: (Room | Opening)[], onApproveAll: () => void) => {
    const unchecked = items.filter((item) => !item.approved).length
    return (
      <div className="title">
        <h2>
          {items.length === 1 ? `1 ${one}` : `${items.length} ${many}`}
          {unchecked > 0 ? `, ${unchecked} to check` : ', all checked'}
        </h2>
        {unchecked > 1 && (
          <button type="button" className="link" onClick={onApproveAll}>
            Tick all
          </button>
        )}
      </div>
    )
  }

  return (
    <section className="panel">
      <nav className="stages" aria-label="What to check">
        {stages.map((name) => (
          <button key={name} type="button" aria-current={stage === name ? 'step' : undefined} onClick={() => onStage(name)}>
            {name}
          </button>
        ))}
      </nav>

      {stage === 'Rooms' ? (
        <>
          <h1>Tap once in each room</h1>
          <p>PlanFlow looks for the walls around your tap. If an edge is off its wall, drag it there.</p>
          <p role="status" className="message">
            {message}
          </p>
          {missed && onDraw && (
            <button type="button" className="button" onClick={onDraw}>
              Draw this room by hand
            </button>
          )}
          {rooms.length > 0 && (
            <div>
              {title('room', 'rooms', rooms, () => onRooms(() => ({ approved: true })))}
              <ul className="rows" onPointerLeave={() => onPoint()}>
                {rooms.map((room) =>
                  row(
                    room,
                    roomName(room),
                    'Edges right',
                    <>
                      <span className={`tag${room.approved ? ' approved' : ''}`} aria-hidden="true">
                        {room.id}
                      </span>
                      <Field
                        value={room.name ?? ''}
                        list="usual-names"
                        placeholder={`Room ${room.id}`}
                        aria-label={`Name of room ${room.id}`}
                        maxLength={40}
                        onDone={(typed) => onRooms((one) => (one.id === room.id ? { name: typed.trim() || undefined } : {}))}
                      />
                    </>,
                    () => onRooms((one) => (one.id === room.id ? { approved: !one.approved } : {})),
                    () => onLayout((old) => removeRoom(old, room.id), `${roomName(room)} removed.`),
                  ),
                )}
              </ul>
              <datalist id="usual-names">
                {usualNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          )}
          <button type="button" className="button main" disabled={!rooms.length} onClick={() => onStage('Doors and windows')}>
            Check the doors and windows
          </button>
        </>
      ) : stage === 'Doors and windows' ? (
        <>
          <h1>Check the doors and windows</h1>
          <p>PlanFlow marks where the walls are broken. Tap a mark to change it, or tap a wall to add one it missed.</p>
          <p role="status" className="message">
            {message || (!openings.length && 'None yet. Tap a wall next to one of your rooms to add a door or window.')}
          </p>
          {openings.length > 0 && (
            <div>
              {title('opening', 'openings', openings, () => onOpenings(() => ({ approved: true })))}
              <ul className="rows" onPointerLeave={() => onPoint()}>
                {openings.map((opening) => {
                  const { kind, place } = openingName(layout, opening)
                  return row(
                    opening,
                    `${kind}, ${place}`,
                    'Right',
                    <>
                      <select
                        value={opening.kind}
                        aria-label={`Kind of opening, ${place}`}
                        onChange={(event) =>
                          onOpenings((one) =>
                            one.id === opening.id ? { kind: event.target.value as Opening['kind'], approved: true } : {},
                          )
                        }
                      >
                        <option value="door">Door</option>
                        <option value="window">Window</option>
                        <option value="gap">Gap</option>
                      </select>
                      <span>{place}</span>
                    </>,
                    () => onOpenings((one) => (one.id === opening.id ? { approved: !one.approved } : {})),
                    () => onLayout((old) => ({ openings: old.openings.filter((one) => one.id !== opening.id) }), `${kind} removed.`),
                  )
                })}
              </ul>
            </div>
          )}
          <button type="button" className="button main" disabled={!rooms.length} onClick={() => onStage('Size')}>
            Set the real size
          </button>
        </>
      ) : (
        <>
          <h1>Set the real size</h1>
          <p>Type one size you know, and all the others follow.</p>
          <p role="status" className="message">
            {message ||
              (!rooms.length
                ? 'Tap your rooms first. Their sizes appear here.'
                : !layout.scale && `These sizes are a guess. PlanFlow takes a usual door to be ${unit === 'metres' ? '80 cm' : writeLength(0.8, unit)} wide.`)}
          </p>
          <label className="unit">
            Sizes in
            <select value={unit} onChange={(event) => onUnit(event.target.value as Unit)}>
              <option value="metres">metres</option>
              <option value="feet">feet</option>
            </select>
          </label>
          <ul className="rows sizes" onPointerLeave={() => onPoint()}>
            {rooms.map((room) => {
              const [left, top, right, bottom] = room.box
              const size = (name: string, pixels: number) => (
                <Field
                  value={writeLength(pixels * metresPerPixel(layout), unit)}
                  aria-label={`${name} of ${roomName(room)} in ${unit}`}
                  onFocus={(event) => event.target.select()}
                  onDone={(typed) => {
                    const metres = readLength(typed, unit)
                    onLayout(
                      () => (metres ? { scale: metres / pixels } : undefined),
                      metres ? 'All sizes now follow the one you typed.' : `Type a size such as ${writeLength(3.45, unit)}.`,
                    )
                  }}
                />
              )
              return (
                <Row key={room.id} selected={selected === room.id} onPoint={() => onPoint(room.id)} onSelect={() => selected !== room.id && onSelect(room.id)}>
                  <span className="tag approved" aria-hidden="true">
                    {room.id}
                  </span>
                  <span>{roomName(room)}</span>
                  {size('Width', right - left)}
                  <span aria-hidden="true">×</span>
                  {size('Depth', bottom - top)}
                </Row>
              )
            })}
          </ul>
          <button type="button" className="button main" disabled={!rooms.length} onClick={onNext}>
            Build the house
          </button>
        </>
      )}

      <p className="note">
        {saving && 'Your work is saved on this device as you go. '}
        Rooms and Export are still being built.{' '}
        <a href="https://github.com/felixparejapmdit/PlanFlow/blob/main/docs/PLAN.md" target="_blank" rel="noreferrer">
          See what's planned
        </a>
      </p>
    </section>
  )
}

interface RowProps {
  selected: boolean
  onPoint: () => void
  onSelect: () => void
  children: ReactNode
}

function Row({ selected, onPoint, onSelect, children }: RowProps) {
  const line = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (selected) line.current?.scrollIntoView({ block: 'nearest' }) // it may have been chosen on the plan
  }, [selected])
  return (
    <li ref={line} className={selected ? 'selected' : undefined} onPointerEnter={onPoint} onClick={onSelect} onFocus={onSelect}>
      {children}
    </li>
  )
}
