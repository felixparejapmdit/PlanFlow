import { useEffect, useState } from 'react'
import { noWork, placeRoom, type Work } from '../layout/project.ts'
import { openPlan, type Plan } from '../plan/openPlan.ts'
import { samples } from '../plan/samples.ts'
import { CheckStep } from './CheckStep.tsx'
import { PlanCanvas } from './PlanCanvas.tsx'
import { PlanStep } from './PlanStep.tsx'
import { ThemeSwitch } from './ThemeSwitch.tsx'
import { UpdateNotice } from './UpdateNotice.tsx'

/** Where a plan picture comes from: an address for a sample, or a file the user added. */
export interface Source {
  name: string
  picture: string | Blob
}

const steps = ['Plan', 'Check', 'Walk', 'Rooms', 'Export'] as const

function usePlan(source: Source) {
  const [opened, setOpened] = useState<{ source: Source; plan?: Plan }>()
  useEffect(() => {
    let plan: Plan | undefined
    let left = false
    openPlan(source.name, source.picture).then(
      (ready) => {
        plan = ready
        if (left) plan.close()
        else setOpened({ source, plan })
      },
      () => left || setOpened({ source }),
    )
    return () => {
      left = true
      plan?.close()
    }
  }, [source])
  const current = opened?.source === source ? opened : undefined
  return { plan: current?.plan, failed: current !== undefined && !current.plan }
}

export function App() {
  const [step, setStep] = useState<'Plan' | 'Check'>('Plan')
  const [source, setSource] = useState<Source>(samples[0])
  const [own, setOwn] = useState<Source>()
  const [workBySource, setWork] = useState(new Map<Source, Work>()) // switching plans must not lose tapped rooms
  const { plan, failed } = usePlan(source)
  const work = workBySource.get(source) ?? noWork

  const change = (next: (work: Work) => Work) =>
    setWork((all) => new Map(all).set(source, next(all.get(source) ?? noWork)))

  const choose = (next: Source) => {
    change((old) => ({ ...old, message: '' }))
    setSource(next)
  }

  const tap = async (x: number, y: number) => {
    if (!plan) return
    change((old) => ({ ...old, message: 'Looking for the walls around that spot.' }))
    try {
      const box = await plan.findRoom(x, y)
      change((old) => placeRoom(old, [x, y], box))
    } catch {
      change((old) => ({ ...old, message: "PlanFlow couldn't read this plan. Open it again, or try another picture." }))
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
      </header>

      <main>
        <div className="canvas">
          {plan && (
            <PlanCanvas
              key={plan.url}
              plan={plan}
              rooms={work.rooms}
              selected={step === 'Check' ? work.selected : undefined}
              onTap={step === 'Check' ? tap : undefined}
            />
          )}
          {failed && (
            <p role="alert" className="failed">
              PlanFlow couldn't open that file. Choose a JPG or PNG picture of a plan.
            </p>
          )}
          <UpdateNotice />
        </div>

        {step === 'Plan' ? (
          <PlanStep
            source={source}
            own={own}
            ready={Boolean(plan)}
            onChoose={choose}
            onAdd={(file) => {
              const added = { name: file.name.replace(/\.\w+$/, ''), picture: file }
              setOwn(added)
              choose(added)
            }}
            onNext={() => setStep('Check')}
          />
        ) : (
          <CheckStep
            {...work}
            onSelect={(selected) => change((old) => ({ ...old, selected }))}
            onApprove={(id, approved) =>
              change((old) => ({ ...old, rooms: old.rooms.map((room) => (room.id === id ? { ...room, approved } : room)) }))
            }
            onRemove={(id) =>
              change((old) => ({ rooms: old.rooms.filter((room) => room.id !== id), message: `Room ${id} removed.` }))
            }
          />
        )}
      </main>
    </div>
  )
}
