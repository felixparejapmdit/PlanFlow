import type { Project } from '../layout/project.ts'
import { Icon } from './Icon.tsx'

interface Props {
  projects: Project[]
  openId?: string
  ready: boolean
  onChoose: (id: string) => void
  onAdd: (file: File) => void
  onRemove: (project: Project) => void
  onNext: () => void
}

export function PlanStep({ projects, openId, ready, onChoose, onAdd, onRemove, onNext }: Props) {
  const isOwn = ({ picture }: Project) => typeof picture !== 'string'
  const groups: [string, Project[]][] = [
    ['Your plans', projects.filter(isOwn)],
    ['Or try a plan from 1921', projects.filter((one) => !isOwn(one))],
  ]
  return (
    <section className="panel">
      <h1>Start with a floor plan</h1>
      <p>Your plan stays on this device.</p>

      <label className="button">
        <Icon name="add" />
        Add your own plan
        <input
          type="file"
          className="hidden"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onAdd(file)
            event.target.value = '' // choosing the same file again should work
          }}
        />
      </label>

      {groups.map(
        ([title, plans]) =>
          plans.length > 0 && (
            <fieldset key={title} className="plans">
              <legend>{title}</legend>
              {plans.map((one) => (
                <div key={one.id}>
                  <label>
                    <input type="radio" name="plan" checked={openId === one.id} onChange={() => onChoose(one.id)} />
                    <span>{one.name}</span>
                    <Icon name="check" />
                  </label>
                  {isOwn(one) && (
                    <button type="button" className="quiet" onClick={() => onRemove(one)} aria-label={`Remove ${one.name}`}>
                      <Icon name="remove" />
                    </button>
                  )}
                </div>
              ))}
            </fieldset>
          ),
      )}

      <button type="button" className="button main" disabled={!ready} onClick={onNext}>
        Check the rooms
      </button>
    </section>
  )
}
