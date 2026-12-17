import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { filmOn, type Film } from '../export/film.ts'
import { bytesOf, writeProject } from '../export/projectFile.ts'
import { saveFile } from '../export/save.ts'
import { label, loadFonts, shapes, type Shape } from '../export/sheet.ts'
import type { Project } from '../layout/project.ts'
import { fps, framesOf, longest, opening, planFilm, type Stop } from '../path/route.ts'
import type { Paper } from '../scene/stage.ts'
import type { Home, View } from '../scene/view.ts'
import { useRemembered } from '../storage/useRemembered.ts'
import { useMoment } from './useHouse.ts'

interface Props {
  project: Project
  home: Home
  view: View
  stops: Stop[]
  paper: Paper
}

type Work = { done: number; left?: number } | { url: string; size: number } | { problem: string }

const inWords = (seconds: number) => {
  const unit = seconds < 90 ? 'second' : 'minute'
  return new Intl.NumberFormat('en', { style: 'unit', unit, unitDisplay: 'long', maximumFractionDigits: 0 }).format(unit === 'second' ? seconds : seconds / 60)
}

/** Makes the video. The canvas shows a frame of it, then every frame while it's being made, and then the video itself. */
export function ExportStep({ project, home: { house, furniture }, view, stops, paper }: Props) {
  const { name } = project
  const canvas = useRef<HTMLCanvasElement>(null)
  const moment = useMoment(view)
  const [shapeId, setShapeId] = useRemembered<Shape['id']>('shape', 'upright')
  const shape = shapes.find(({ id }) => id === shapeId) ?? shapes[0]
  const [length, setLength] = useState(longest)
  const whole = useMemo(() => planFilm(house, furniture, stops), [house, furniture, stops])
  const walk = useMemo(() => (length === longest ? whole : planFilm(house, furniture, stops, length)), [whole, length])
  const film = useMemo<Film>(() => ({ shape, walk, house, paper, name }), [shape, walk, paper, name])
  const [work, setWork] = useState<Work | undefined>(() =>
    'VideoEncoder' in window ? undefined : { problem: "This browser can't make videos. Chrome, Edge, Safari and Firefox can on a computer, and so can most phones with a recent Chrome or Safari." },
  )
  const [note, setNote] = useState('')
  const [kept, setKept] = useState('')
  const stopping = useRef<AbortController>(null)
  const frames = framesOf(walk)
  const making = work && 'done' in work
  const ready = work && 'url' in work

  useEffect(() => {
    if (work && !('problem' in work)) return
    let left = false
    loadFonts().then(() => left || filmOn(canvas.current!, view, film)(opening + (walk.stops[0]?.frame ?? 0) + fps))
    return () => void (left = true)
  }, [film, work, moment])
  useEffect(
    () => () => {
      stopping.current?.abort()
      setWork((old) => (old && 'problem' in old ? old : undefined)) // what was made no longer fits the choices
    },
    [film],
  )
  useEffect(() => {
    if (ready) return () => URL.revokeObjectURL(work.url)
  }, [work])

  const make = async () => {
    const stop = (stopping.current = new AbortController())
    const began = performance.now()
    let shown = 0
    setWork({ done: 0 })
    const awake = await navigator.wakeLock?.request('screen').catch(() => undefined) // a phone that falls asleep would stop halfway
    try {
      const { makeVideo } = await import('../export/video.ts')
      const file = await makeVideo(canvas.current!, view, film, (done) => {
        const now = performance.now()
        if (now - shown < 200) return
        shown = now
        const left = ((now - began) / done) * (frames - done) / 1000
        setWork({ done, left: done > fps ? Math.ceil(left) : undefined })
      }, stop.signal)
      setWork(file ? { url: URL.createObjectURL(file), size: file.size } : { problem: "This browser can't make videos of this size." })
    } catch {
      setWork(stop.signal.aborted ? undefined : { problem: "The video couldn't be finished. Close other tabs or choose a shorter one, and try again." })
    }
    awake?.release()
  }

  const saveModel = async () => {
    setNote('Making the 3D file.')
    try {
      const { makeModel } = await import('../export/model.ts')
      const file = await makeModel(view, film)
      saveFile(file, `${name}.glb`)
      setNote(`3D file saved: ${Math.max(1, Math.round(file.size / 1e6))} MB.`)
    } catch {
      setNote("The 3D file couldn't be made. Close other tabs and try again.")
    }
  }

  const saveProject = async () => {
    try {
      const file = new Blob([writeProject(name, await bytesOf(project.picture), project.layout)], { type: 'application/json' })
      saveFile(file, `${name}.planflow.json`)
      setKept(`Project file saved: ${Math.max(1, Math.round(file.size / 1e6))} MB.`)
    } catch {
      setKept("The project file couldn't be saved. Try again.")
    }
  }

  const ratio = { '--ratio': shape.width / shape.height } as CSSProperties
  return (
    <>
      <div className="canvas">
        {ready ? (
          <video className="film" style={ratio} src={work.url} controls playsInline aria-label={`The video: ${name}`} />
        ) : (
          <canvas ref={canvas} className="film" style={ratio} role="img" aria-label={`A frame of the video, with the house in 3D, the plan of ${name} and the words “${label}”`} />
        )}
      </div>
      <section className="panel">
        <h1>Save the walk as a video</h1>
        <p>Every frame shows the original plan and the words “{label}”.</p>
        <fieldset disabled={making}>
          <legend>Shape</legend>
          <div className="stages shapes">
            {shapes.map((one) => (
              <button key={one.id} type="button" aria-pressed={one === shape} onClick={() => setShapeId(one.id)}>
                <span style={{ aspectRatio: one.width / one.height }} />
                {one.name}
              </button>
            ))}
          </div>
          <p>{shape.use}</p>
        </fieldset>
        <fieldset disabled={making}>
          <legend>Length</legend>
          <div className="stages">
            {[longest, 30, 15].filter((one) => one === longest || one * fps < framesOf(whole)).map((one) => (
              <button key={one} type="button" aria-pressed={one === length} onClick={() => setLength(one)}>
                {one === longest ? 'Whole walk' : inWords(one)}
              </button>
            ))}
          </div>
          <p>
            {inWords(Math.round(frames / fps))}
            {walk.stops.length < whole.stops.length
              ? `, with the first ${walk.stops.length} of ${whole.stops.length} stops. Their order can be changed in Walk.`
              : `, with ${walk.stops.length === 1 ? 'one stop' : `all ${walk.stops.length} stops`}.`}
          </p>
        </fieldset>
        {making && (
          <div className="making">
            <progress max={frames} value={work.done} aria-label="Making the video" />
            <p>
              Frame {work.done.toLocaleString('en')} of {frames.toLocaleString('en')}
              {work.left !== undefined && `, about ${inWords(work.left)} left`}
            </p>
          </div>
        )}
        <p role="status" className={work && 'problem' in work ? 'problem' : undefined}>
          {moment.lighting && 'Working out the daylight.'}
          {ready && `The video is ready: ${Math.max(1, Math.round(work.size / 1e6))} MB.`}
          {work && 'problem' in work && work.problem}
        </p>
        {making ? (
          <button type="button" className="button last" onClick={() => stopping.current?.abort()}>
            Cancel
          </button>
        ) : ready ? (
          <a className="button main" href={work.url} download={`${name} walkthrough.mp4`}>
            Save the video
          </a>
        ) : (
          <button type="button" className="button main" disabled={moment.lighting || !('VideoEncoder' in window) || !walk.frames.length} onClick={make}>
            Make the video
          </button>
        )}
        <div className="file">
          <h2>3D file</h2>
          <p>
            For Blender and other 3D programs: the house in its style, and a camera that takes this walk with the plan and the label in its picture.{' '}
            <a href="https://github.com/felixparejapmdit/PlanFlow/blob/main/blender/README.md" target="_blank" rel="noreferrer">
              Render it with realistic light in Blender
            </a>
          </p>
          <p role="status">{note}</p>
          <button type="button" className="button" disabled={making || moment.lighting || !walk.frames.length} onClick={saveModel}>
            Save the 3D file
          </button>
        </div>
        <div className="file">
          <h2>Project file</h2>
          <p>Keeps this plan with its rooms, walk, style and furniture. Add it in the Plan step to open it again, here or on another device.</p>
          <p role="status">{kept}</p>
          <button type="button" className="button" onClick={saveProject}>
            Save the project file
          </button>
        </div>
      </section>
    </>
  )
}
