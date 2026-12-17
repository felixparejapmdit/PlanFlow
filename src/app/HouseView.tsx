import { useEffect, useRef, type CSSProperties } from 'react'
import { fps, type Walk } from '../path/route.ts'
import type { View } from '../scene/view.ts'
import { Icon } from './Icon.tsx'
import { useMoment } from './useHouse.ts'

function clock(frame: number) {
  const seconds = Math.round(frame / fps)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

interface Props {
  view: View
  walk: Walk
  /** What to call a room. */
  nameOf: (room: number) => string
}

/** The house in 3D, as large as the space there is for it. */
export function HouseCanvas({ view }: { view: View }) {
  const host = useRef<HTMLDivElement>(null)
  const { place } = useMoment(view)
  useEffect(() => {
    const { canvas } = view
    Object.assign(canvas, { tabIndex: 0, role: 'application' })
    host.current!.append(canvas)
    const watch = new ResizeObserver(([{ contentRect }]) => view.resize(contentRect.width, contentRect.height))
    watch.observe(host.current!)
    return () => {
      watch.disconnect()
      view.pause()
      canvas.remove()
    }
  }, [view])
  useEffect(() => {
    view.canvas.ariaLabel =
      place === 'above'
        ? 'The house in 3D, from above. Turn it with the arrow keys.'
        : 'The house in 3D, from inside. Walk with the up and down arrow keys, and turn with left and right.'
  }, [view, place])
  return <div ref={host} className="house" />
}

/** The house in 3D, with the guided walk under it like a film. */
export function HouseView({ view, walk, nameOf }: Props) {
  const { place, playing, frame, lighting } = useMoment(view)
  const end = Math.max(1, walk.frames.length / 3 - 1)
  const here = walk.stops.findLast((stop) => stop.frame <= frame + fps) ?? walk.stops[0]

  return (
    <>
      <HouseCanvas view={view} />
      <div className="stages places" role="group" aria-label="Where to look from">
        <button type="button" aria-pressed={place === 'above'} onClick={view.goAbove}>
          From above
        </button>
        <button type="button" aria-pressed={place === 'inside'} onClick={view.goInside}>
          Inside
        </button>
      </div>
      <p role="status" className="lighting">
        {lighting && <span>Working out the daylight</span>}
      </p>
      <div className="player">
        <button type="button" className="quiet" aria-label={playing ? 'Pause' : 'Play the walk'} onClick={playing ? view.pause : view.play}>
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <div className="track" style={{ '--at': frame / end } as CSSProperties}>
          {walk.stops.map((stop, i) => (
            <span key={i} style={{ left: `${(stop.frame / end) * 100}%` }} />
          ))}
          <input
            type="range"
            max={end}
            value={Math.round(frame)}
            aria-label="Place in the walk"
            aria-valuetext={`${clock(frame)} of ${clock(end)}${here ? `, ${nameOf(here.room)}` : ''}`}
            onChange={(event) => view.seek(+event.target.value)}
          />
        </div>
        <span>
          {clock(frame)} / {clock(end)}
        </span>
      </div>
    </>
  )
}
