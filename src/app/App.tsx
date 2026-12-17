import { useEffect, useState } from 'react'
import {
  drawRoom, emptyLayout, placeRoom, roomAt, roomName, suggest, tapWall, type Layout, type Opening, type Project, type Room,
} from '../layout/project.ts'
import { bytesOf, longestName, readProject, Unopenable } from '../export/projectFile.ts'
import { copyPicture, openPlan, type Plan } from '../plan/openPlan.ts'
import type { Box } from '../plan/findRoom.ts'
import type { Unit } from '../layout/size.ts'
import { samples } from '../plan/samples.ts'
import { straighten, type Corner } from '../plan/straighten.ts'
import { useSaving, type Loaded } from '../storage/projects.ts'
import { useRemembered } from '../storage/useRemembered.ts'
import { CheckStep, type Stage } from './CheckStep.tsx'
import { CropCanvas } from './CropCanvas.tsx'
import { ExportStep } from './ExportStep.tsx'
import { Icon } from './Icon.tsx'
import { HouseView } from './HouseView.tsx'
import { PlanCanvas } from './PlanCanvas.tsx'
import { PlanStep } from './PlanStep.tsx'
import { nameIn } from './RouteMap.tsx'
import { StyleStep } from './StyleStep.tsx'
import { ThemeSwitch } from './ThemeSwitch.tsx'
import { UpdateNotice } from './UpdateNotice.tsx'
import { useHouse } from './useHouse.ts'
import { WalkStep } from './WalkStep.tsx'

const steps = ['Plan', 'Check', 'Walk', 'Style', 'Export'] as const
const couldNotOpen = "PlanFlow couldn't open that file. Choose a JPG or PNG picture of a plan, or a project file saved in PlanFlow."

function usePlan(picture?: Project['picture']) {
  const [opened, setOpened] = useState<{ picture: Project['picture']; plan?: Plan }>()
  useEffect(() => {
    if (!picture) return
    let plan: Plan | undefined
    let left = false
    openPlan(picture).then(
      (ready) => {
        plan = ready
        if (left) plan.close()
        else setOpened({ picture, plan })
      },
      () => left || setOpened({ picture }),
    )
    return () => {
      left = true
      plan?.close()
      setOpened((now) => (now?.picture === picture ? undefined : now)) // a sample chosen again must not get its closed plan back
    }
  }, [picture])
  const current = opened?.picture === picture ? opened : undefined
  return { plan: current?.plan, failed: current !== undefined && !current.plan }
}

interface Props {
  /** Plans kept on this device, the latest first. Null when the device refuses to keep anything. */
  saved: Loaded[] | null
}

export function App({ saved }: Props) {
  const latest = saved?.[0]
  const [projects, setProjects] = useState<Project[]>(() => {
    const own = (saved ?? []).filter(({ picture }) => typeof picture !== 'string')
    const known = samples.map((sample) => ({ ...sample, layout: saved?.find(({ id }) => id === sample.id)?.layout ?? emptyLayout }))
    return [...own, ...known].map((one) => ({ ...one, earlier: [], message: '' }))
  })
  const [openId, setOpenId] = useState<string | undefined>(latest?.id ?? samples[0].id)
  const [step, setStep] = useState<(typeof steps)[number]>(latest?.layout.rooms.length ? 'Check' : 'Plan')
  const [stage, setStage] = useState<Stage>('Rooms')
  const [pointed, setPointed] = useState<number>()
  const [corners, setCorners] = useState<Corner[]>() // while the picture is being cropped
  const [working, setWorking] = useState(false)
  const [unreadable, setUnreadable] = useState('') // why the file the user chose didn't open
  const [unit, setUnit] = useRemembered<Unit>('unit', navigator.language === 'en-US' ? 'feet' : 'metres')
  const { unsaved, erase } = useSaving(projects, saved !== null)
  const project = projects.find(({ id }) => id === openId)
  const { plan, failed } = usePlan(project?.picture)
  const { view, home, look, stops, walk, paper } = useHouse(project?.layout, plan, step)
  const canUndo = ['Check', 'Walk', 'Style'].includes(step) && project !== undefined && project.earlier.length > 0

  const update = (id: string | undefined, next: (project: Project) => Project) =>
    setProjects((all) => all.map((one) => (one.id === id ? next(one) : one)))

  /** Changes the open plan. When its layout changes, the one before it can be brought back. */
  const change = (next: (project: Project) => Project) =>
    update(openId, (old) => {
      const after = next(old)
      return after.layout === old.layout ? after : { ...after, earlier: [...old.earlier, old.layout] }
    })
  const changeLayout = (part: (layout: Layout) => Partial<Layout> | undefined, message = '') =>
    change((old) => {
      const changed = part(old.layout)
      return { ...old, message, layout: changed ? { ...old.layout, ...changed } : old.layout }
    })
  const changeRooms = (part: (room: Room) => Partial<Room>, message?: string) =>
    changeLayout(({ rooms }) => ({ rooms: rooms.map((room) => ({ ...room, ...part(room) })) }), message)
  const changeOpenings = (part: (opening: Opening) => Partial<Opening>) =>
    changeLayout(({ openings }) => ({ openings: openings.map((one) => ({ ...one, ...part(one) })) }))

  const undo = () =>
    update(openId, ({ earlier, ...old }) => ({
      ...old,
      layout: earlier.at(-1) ?? old.layout,
      earlier: earlier.slice(0, -1),
      selected: undefined,
      message: 'Last change undone.',
    }))

  /** Looks for the doors and windows of rooms that just got new edges. This belongs to the change that came before it. */
  const findOpenings = async (rooms: Pick<Room, 'id' | 'box'>[]) => {
    for (const { id, box } of rooms) {
      const found = (await plan?.findOpenings(box)) ?? []
      update(openId, (old) =>
        old.layout.rooms.some((room) => room.box === box) ? { ...old, layout: suggest(old.layout, id, found) } : old,
      )
    }
  }

  const openStage = (next: Stage) => {
    setStage(next)
    change((old) => ({ ...old, selected: undefined, message: '' }))
    if (next === 'Doors and windows' && project && !project.layout.openings.length) findOpenings(project.layout.rooms)
  }

  const choose = (id?: string) => {
    change((old) => ({ ...old, selected: undefined, message: '' }))
    setStage('Rooms')
    setCorners(undefined)
    setUnreadable('')
    setOpenId(id)
  }

  /** Adds a picture of a plan, or opens a project file. Either way it becomes a new plan, so nothing gets replaced. */
  const add = async (file: File) => {
    choose() // clears the canvas while the picture is read
    try {
      const opened =
        file.type === 'application/json' || /\.json$/i.test(file.name)
          ? readProject(await file.text())
          : { name: file.name.replace(/\.\w+$/, '').slice(0, longestName), picture: file, layout: emptyLayout }
      const picture = await copyPicture(opened.picture)
      const id = new Date().toISOString()
      setProjects((all) => [{ ...opened, id, picture, earlier: [], message: '' }, ...all])
      setOpenId(id)
      navigator.storage?.persist?.() // asks the browser not to clear the user's plans when space runs low
    } catch (error) {
      setUnreadable(error instanceof Unopenable ? error.message : couldNotOpen)
    }
  }

  /** A copy of a plan to try changes on, with everything made of it so far. */
  const copy = async ({ name, picture, layout }: Project) => {
    const id = new Date().toISOString()
    const own = await bytesOf(picture)
    setProjects((all) => [{ id, name: `Copy of ${name}`.slice(0, longestName), picture: own, layout, earlier: [], message: '' }, ...all])
    setOpenId(id)
  }

  /** Replaces the open picture by a part of it. Rooms found on the old picture don't fit the new one. */
  const crop = async (to: Corner[]) => {
    if (!project || typeof project.picture === 'string') return
    if (project.layout.rooms.length && !confirm("This picture's rooms will be cleared, because they won't fit the new picture. Go on?")) return
    setCorners(undefined)
    setWorking(true)
    const picture = await straighten(project.picture, to)
    update(project.id, (old) => ({ ...old, picture, layout: { ...emptyLayout }, earlier: [] }))
    setWorking(false)
  }

  const remove = ({ id, name }: Project) => {
    if (!confirm(`Remove “${name}” and its rooms from this device? This can't be undone.`)) return
    setProjects((all) => all.filter((one) => one.id !== id))
    if (id === openId) setOpenId(samples[0].id)
    erase(id)
  }

  const tap = async (x: number, y: number, reach: number) => {
    if (!plan) return
    if (stage === 'Doors and windows') return change((old) => tapWall(old, [x, y], reach))
    if (stage === 'Size') return change((old) => ({ ...old, selected: roomAt(old.layout, [x, y])?.id }))
    change((old) => ({ ...old, message: 'Looking for the walls around that spot.' }))
    try {
      const { box, openings } = await plan.findRoom(x, y)
      change((old) => placeRoom(old, [x, y], box, openings))
    } catch {
      change((old) => ({ ...old, message: "PlanFlow couldn't read this plan. Open it again, or try another picture." }))
    }
  }

  const reshape = (id: number, box: Box) => {
    if (stage === 'Doors and windows') {
      return changeOpenings((one) =>
        one.id === id ? { from: box[one.side % 2 ? 0 : 1], to: box[one.side % 2 ? 2 : 3], approved: true } : {},
      )
    }
    const name = project?.layout.rooms.find((room) => room.id === id)
    changeRooms(
      (room) => (room.id === id ? { box, approved: false } : {}),
      `${name && roomName(name)} changed. Tick “Edges right” when all four follow the walls.`,
    )
    findOpenings([{ id, box }])
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLInputElement && event.target.type === 'text'
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z' && !typing && canUndo) {
        event.preventDefault()
        undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const undoButton = canUndo && (
    <button type="button" className="button undo" onClick={undo}>
      <Icon name="undo" />
      Undo
    </button>
  )

  return (
    <div className="app">
      <header className="bar">
        <p className="brand">
          <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width="28" height="28" />
          PlanFlow
        </p>
        <nav className="steps" aria-label="Steps">
          <ol>
            {steps.map((name) => (
              <li key={name}>
                <button type="button" aria-current={step === name ? 'step' : undefined} onClick={() => setStep(name)}>
                  {name}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <ThemeSwitch />
        {unsaved && (
          <p role="alert" className="unsaved">
            PlanFlow can't save on this device right now. Changes will be lost when you close this page, unless you save the project file in the Export step.
          </p>
        )}
      </header>

      <main>
        {step === 'Export' && project && home && view && paper ? (
          <ExportStep project={project} home={home} view={view} stops={stops!} paper={paper} />
        ) : step === 'Style' && project && plan && home && view && paper ? (
          <StyleStep key={project.id} project={project} plan={plan} home={home} look={look} view={view} paper={paper} onLayout={(part, message) => changeLayout(() => part, message)} onNext={() => setStep('Export')}>
            {undoButton}
          </StyleStep>
        ) : (
          <>
            <div className="canvas">
              {plan && corners && <CropCanvas plan={plan} corners={corners} onMove={setCorners} />}
              {project && !failed && (working || !plan) && (
                <p role="status" className="wait">
                  Opening the picture
                </p>
              )}
              {step === 'Walk' && home && view && walk && project && <HouseView view={view} walk={walk} nameOf={(room) => nameIn(project.layout, room)} />}
              {home && view === undefined && (
                <p role="status" className="wait">
                  Building the house
                </p>
              )}
              {home && view === null && (
                <p role="alert" className="failed">
                  This browser can't show 3D. Try another browser, or switch on graphics acceleration in its settings.
                </p>
              )}
              {project && plan && !corners && !working && !home && (
                <PlanCanvas
                  key={plan.url}
                  plan={plan}
                  name={project.name}
                  layout={project.layout}
                  stage={step === 'Check' ? stage : undefined}
                  unit={unit}
                  selected={project.selected}
                  pointed={pointed}
                  onTap={tap}
                  onReshape={reshape}
                />
              )}
              {undoButton}
              {(failed || unreadable) && (
                <p role="alert" className="failed">
                  {unreadable || couldNotOpen}
                </p>
              )}
            </div>

            {step === 'Plan' || !project ? (
              <PlanStep
                projects={projects}
                openId={openId}
                plan={working ? undefined : plan}
                corners={corners}
                onCorners={setCorners}
                onStraighten={crop}
                onChoose={choose}
                onAdd={add}
                onCopy={copy}
                onRename={(id, name) => update(id, (old) => ({ ...old, name }))}
                onRemove={remove}
                onNext={() => setStep('Check')}
              />
            ) : home ? (
              plan && view && walk && (
                <WalkStep
                  project={project}
                  plan={plan}
                  house={home.house}
                  view={view}
                  walk={walk}
                  stops={stops!}
                  onWalk={(next, message) => changeLayout(() => ({ walk: next }), message)}
                  onNext={() => setStep('Style')}
                />
              )
            ) : step !== 'Check' ? (
              <section className="panel">
                <h1>There's no house yet</h1>
                <p>It's built from the rooms on your plan, so tap those first.</p>
                <button type="button" className="button main" onClick={() => setStep('Check')}>
                  Check the rooms
                </button>
              </section>
            ) : (
              <CheckStep
                project={project}
                stage={stage}
                unit={unit}
                saving={!unsaved}
                onStage={openStage}
                onUnit={setUnit}
                onPoint={setPointed}
                onSelect={(selected) => change((old) => ({ ...old, selected }))}
                onRooms={changeRooms}
                onOpenings={changeOpenings}
                onLayout={changeLayout}
                onDraw={plan && (() => change((old) => drawRoom(old, plan)))}
                onNext={() => setStep('Walk')}
              />
            )}
          </>
        )}
      </main>
      <UpdateNotice />
    </div>
  )
}
