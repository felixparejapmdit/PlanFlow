import type { Layout, Project } from '../layout/project.ts'
import { roomAt, roomName } from '../layout/project.ts'
import { fps, type Walk } from '../path/route.ts'
import type { Plan } from '../plan/openPlan.ts'
import type { House } from '../scene/house.ts'
import type { View } from '../scene/view.ts'
import { Icon } from './Icon.tsx'
import { nameIn, RouteMap } from './RouteMap.tsx'
import { useMoment } from './useHouse.ts'

interface Props {
  project: Project
  plan: Plan
  house: House
  view: View
  walk: Walk
  /** The rooms the walk was asked to visit, in order. */
  stops: { room: number }[]
  onWalk: (walk: Layout['walk'], message: string) => void
  onNext: () => void
}

export function WalkStep({ project, plan, house, view, walk, stops, onWalk, onNext }: Props) {
  const { layout, message } = project
  const { place } = useMoment(view)
  const seconds = Math.round(walk.frames.length / 3 / fps)
  const left = layout.rooms.filter(({ id }) => !stops.some(({ room }) => room === id))

  const own = layout.walk ?? stops.map(({ room }) => ({ room }))
  const add = (room: number) => {
    view.expect(own.length)
    onWalk([...own, { room }], `${nameIn(layout, room)} added to the walk.`)
  }
  const move = (from: number, to: number) => {
    const next = [...own]
    const [stop] = next.splice(from, 1)
    next.splice(to, 0, stop)
    onWalk(next, `${nameIn(layout, stop.room)} is now stop ${to + 1}.`)
  }

  return (
    <section className="panel">
      <h1>Walk through the house</h1>
      <p>
        {place === 'above'
          ? 'Press play to walk through it. Drag to turn the house, or tap a room to step inside.'
          : 'Drag to look around. Tap the floor to walk there.'}
      </p>
      <RouteMap
        project={project}
        plan={plan}
        house={house}
        walk={walk}
        view={view}
        onAdd={add}
        onMove={(index, at) => {
          const stop = { room: roomAt(layout, at)?.id ?? own[index].room, at: at.map(Math.round) as [number, number] }
          view.expect(index)
          onWalk(own.with(index, stop), `Stop ${index + 1} moved.`)
        }}
      />
      <div>
        <div className="title">
          <h2>
            {seconds} seconds, {stops.length === 1 ? '1 stop' : `${stops.length} stops`}
          </h2>
          {layout.walk && (
            <button type="button" className="link" onClick={() => onWalk(undefined, 'PlanFlow planned the walk again.')}>
              Plan it again
            </button>
          )}
        </div>
        <ol className="rows route-rows">
          {stops.map(({ room }, index) => {
            const name = nameIn(layout, room)
            const reached = walk.stops.find((stop) => stop.index === index)
            return (
              <li key={index}>
                <span className="tag" aria-hidden="true">
                  {index + 1}
                </span>
                {reached ? (
                  <button type="button" className="name" onClick={() => view.seek(reached.frame)}>
                    {name}
                  </button>
                ) : (
                  <span>
                    {name}
                    <span className="warning">No way in. Add a door or gap in Check, or clear the way in Style.</span>
                  </span>
                )}
                <button type="button" className="quiet" disabled={!index} onClick={() => move(index, index - 1)} aria-label={`Visit ${name} earlier`}>
                  <Icon name="up" />
                </button>
                <button type="button" className="quiet" disabled={index === stops.length - 1} onClick={() => move(index, index + 1)} aria-label={`Visit ${name} later`}>
                  <Icon name="down" />
                </button>
                <button
                  type="button"
                  className="quiet"
                  disabled={stops.length === 1}
                  onClick={() => onWalk(own.toSpliced(index, 1), `${name} taken out of the walk.`)}
                  aria-label={`Take ${name} out of the walk`}
                >
                  <Icon name="remove" />
                </button>
              </li>
            )
          })}
        </ol>
      </div>
      {left.length > 0 && (
        <div>
          <h2>Not on the walk</h2>
          <div className="choices">
            {left.map((room) => (
              <button key={room.id} type="button" className="button" onClick={() => add(room.id)}>
                <Icon name="add" />
                {roomName(room)}
              </button>
            ))}
          </div>
        </div>
      )}
      <p role="status">{message}</p>
      <button type="button" className="button main" onClick={onNext}>
        Style the rooms
      </button>
    </section>
  )
}
