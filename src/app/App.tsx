import { useEffect, useState } from 'react'
import { placeRoom, type Project, type Room } from '../layout/project.ts'
import { copyPicture, openPlan, type Plan } from '../plan/openPlan.ts'
import { samples } from '../plan/samples.ts'
import { useSaving, type Saved } from '../storage/projects.ts'
import { CheckStep } from './CheckStep.tsx'
import { PlanCanvas } from './PlanCanvas.tsx'
import { PlanStep } from './PlanStep.tsx'
import { ThemeSwitch } from './ThemeSwitch.tsx'
import { UpdateNotice } from './UpdateNotice.tsx'

const steps = ['Plan', 'Check', 'Walk', 'Rooms', 'Export'] as const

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
    }
  }, [picture])
  const current = opened?.picture === picture ? opened : undefined
  return { plan: current?.plan, failed: current !== undefined && !current.plan }
}

interface Props {
  /** Plans kept on this device, the latest first. Null when the device refuses to keep anything. */
  saved: Saved[] | null
}

export function App({ saved }: Props) {
  const latest = saved?.[0]
  const [projects, setProjects] = useState<Project[]>(() => [
    ...(saved ?? []).filter(({ picture }) => typeof picture !== 'string').map((own) => ({ ...own, message: '' })),
    ...samples.map((sample) => ({ ...sample, rooms: saved?.find(({ id }) => id === sample.id)?.rooms ?? [] })),
  ])
  const [openId, setOpenId] = useState<string | undefined>(latest?.id ?? samples[0].id)
  const [step, setStep] = useState<'Plan' | 'Check'>(latest?.rooms.length ? 'Check' : 'Plan')
  const [pointed, setPointed] = useState<number>()
  const [unreadable, setUnreadable] = useState(false)
  const { unsaved, erase } = useSaving(projects, saved !== null)
  const project = projects.find(({ id }) => id === openId)
  const { plan, failed } = usePlan(project?.picture)

  const change = (id: string | undefined, next: (project: Project) => Project) =>
    setProjects((all) => all.map((one) => (one.id === id ? next(one) : one)))

  const changeRoom = (id: number, part: Partial<Room>, message = '') =>
    change(openId, (old) => ({
      ...old,
      message,
      rooms: old.rooms.map((room) => (room.id === id ? { ...room, ...part } : room)),
    }))

  const choose = (id?: string) => {
    change(openId, (old) => ({ ...old, message: '' }))
    setUnreadable(false)
    setOpenId(id)
  }

  const add = async (file: File) => {
    choose() // clears the canvas while the picture is read
    try {
      const picture = await copyPicture(file)
      const id = new Date().toISOString()
      setProjects((all) => [{ id, name: file.name.replace(/\.\w+$/, ''), picture, rooms: [], message: '' }, ...all])
      setOpenId(id)
      navigator.storage?.persist?.() // asks the browser not to clear the user's plans when space runs low
    } catch {
      setUnreadable(true)
    }
  }

  const remove = ({ id, name }: Project) => {
    if (!confirm(`Remove “${name}” and its rooms from this device? This can't be undone.`)) return
    setProjects((all) => all.filter((one) => one.id !== id))
    if (id === openId) setOpenId(samples[0].id)
    erase(id)
  }

  const tap = async (x: number, y: number) => {
    if (!plan) return
    change(openId, (old) => ({ ...old, message: 'Looking for the walls around that spot.' }))
    try {
      const box = await plan.findRoom(x, y)
      change(openId, (old) => placeRoom(old, [x, y], box))
    } catch {
      change(openId, (old) => ({ ...old, message: "PlanFlow couldn't read this plan. Open it again, or try another picture." }))
    }
  }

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
                {name === 'Plan' || name === 'Check' ? (
                  <button type="button" aria-current={step === name ? 'step' : undefined} onClick={() => setStep(name)}>
                    {name}
                  </button>
                ) : (
                  <span>
                    {name}
                    <span className="hidden"> is still being built</span>
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
        <ThemeSwitch />
        {unsaved && (
          <p role="alert" className="unsaved">
            PlanFlow can't save on this device right now. Changes will be lost when you close this page.
          </p>
        )}
      </header>

      <main>
        <div className="canvas">
          {project && plan && (
            <PlanCanvas
              key={plan.url}
              plan={plan}
              name={project.name}
              rooms={project.rooms}
              selected={project.selected}
              pointed={pointed}
              onTap={step === 'Check' ? tap : undefined}
              onReshape={(id, box) =>
                changeRoom(id, { box, approved: false }, `Room ${id} changed. Tick “Edges right” when all four follow the walls.`)
              }
            />
          )}
          {(failed || unreadable) && (
            <p role="alert" className="failed">
              PlanFlow couldn't open that file. Choose a JPG or PNG picture of a plan.
            </p>
          )}
          <UpdateNotice />
        </div>

        {step === 'Plan' ? (
          <PlanStep
            projects={projects}
            openId={openId}
            ready={Boolean(plan)}
            onChoose={choose}
            onAdd={add}
            onRemove={remove}
            onNext={() => setStep('Check')}
          />
        ) : (
          <CheckStep
            rooms={project?.rooms ?? []}
            selected={project?.selected}
            message={project?.message ?? ''}
            saving={!unsaved}
            onPoint={setPointed}
            onSelect={(selected) => change(openId, (old) => ({ ...old, selected }))}
            onApprove={(id, approved) => changeRoom(id, { approved })}
            onRemove={(id) =>
              change(openId, (old) => ({
                ...old,
                rooms: old.rooms.filter((room) => room.id !== id),
                message: `Room ${id} removed.`,
              }))
            }
          />
        )}
      </main>
    </div>
  )
}
