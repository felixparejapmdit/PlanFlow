import type { Work } from '../layout/project.ts'
import { Icon } from './Icon.tsx'

interface Props extends Work {
  onSelect: (id: number) => void
  onApprove: (id: number, approved: boolean) => void
  onRemove: (id: number) => void
}

export function CheckStep({ rooms, selected, message, onSelect, onApprove, onRemove }: Props) {
  const unchecked = rooms.filter((room) => !room.approved).length
  return (
    <section className="panel">
      <h1>Tap once in each room</h1>
      <p>PlanFlow looks for the walls around your tap. If a box is wrong, remove it and tap another spot in that room.</p>
      <p role="status" className="message">
        {message}
      </p>

      {rooms.length > 0 && (
        <div>
          <h2>
            {rooms.length === 1 ? '1 room' : `${rooms.length} rooms`}
            {unchecked > 0 ? `, ${unchecked} to check` : ', all checked'}
          </h2>
          <ul className="rooms">
            {rooms.map(({ id, approved }) => (
              <li
                key={id}
                className={selected === id ? 'selected' : undefined}
                onPointerEnter={() => onSelect(id)}
                onFocus={() => onSelect(id)}
              >
                <span className={`tag${approved ? ' approved' : ''}`} aria-hidden="true">
                  {id}
                </span>
                <span>Room {id}</span>
                <label>
                  <input type="checkbox" checked={approved} onChange={(event) => onApprove(id, event.target.checked)} />
                  Edges right<span className="hidden"> for room {id}</span>
                </label>
                <button type="button" className="quiet" onClick={() => onRemove(id)} aria-label={`Remove room ${id}`}>
                  <Icon name="remove" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="note">
        This is an early version. Rooms aren't saved yet, and Walk, Rooms and Export are still being built.{' '}
        <a href="https://github.com/felixparejapmdit/PlanFlow/blob/main/docs/PLAN.md" target="_blank" rel="noreferrer">
          See what's planned
        </a>
      </p>
    </section>
  )
}
