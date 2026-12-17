import { longestName } from '../export/projectFile.ts'
import type { Project } from '../layout/project.ts'
import type { Plan } from '../plan/openPlan.ts'
import { wholePicture, type Corner } from '../plan/straighten.ts'
import { Field } from './Field.tsx'
import { Icon } from './Icon.tsx'

interface Props {
  projects: Project[]
  openId?: string
  plan?: Plan
  /** The corners while the open picture is being cropped. */
  corners?: Corner[]
  onCorners: (corners?: Corner[]) => void
  onStraighten: (corners: Corner[]) => void
  onChoose: (id: string) => void
  onAdd: (file: File) => void
  onCopy: (project: Project) => void
  onRename: (id: string, name: string) => void
  onRemove: (project: Project) => void
  onNext: () => void
}

const isOwn = ({ picture }: Project) => typeof picture !== 'string'

export function PlanStep(props: Props) {
  const { projects, openId, plan, corners, onCorners, onStraighten, onChoose, onAdd, onCopy, onRename, onRemove, onNext } = props
  if (corners) {
    return (
      <section className="panel">
        <h1>Crop and straighten</h1>
        <p>Drag the four corners so that they frame one floor, with its outer walls level. A photo taken at an angle is pulled flat.</p>
        <button type="button" className="button main" onClick={() => onStraighten(corners)}>
          Use this part
        </button>
        <button type="button" className="button" onClick={() => onCorners()}>
          Cancel
        </button>
      </section>
    )
  }
  const open = projects.find(({ id }) => id === openId)
  const groups: [string, Project[]][] = [
    ['Your plans', projects.filter(isOwn)],
    ['Or try a plan from 1921', projects.filter((one) => !isOwn(one))],
  ]
  return (
    <section className="panel">
      <h1>Start with a floor plan</h1>
      <p>Your plan stays on this device. Add a picture of it, or a project file saved in PlanFlow.</p>

      <label className="button">
        <Icon name="add" />
        Add your own plan
        <input
          type="file"
          className="hidden"
          accept="image/png,image/jpeg,image/webp,application/json,.json"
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

      {open && isOwn(open) && (
        <label className="named">
          Name on pictures and videos
          <Field value={open.name} maxLength={longestName} onDone={(typed) => typed.trim() && onRename(open.id, typed.trim())} />
        </label>
      )}

      {plan && open && isOwn(open) && (
        <>
          {Math.max(plan.width, plan.height) < 700 && (
            <p>This picture is small, so some walls may not be found. A larger one works better.</p>
          )}
          <div className="pair">
            <button type="button" className="button" onClick={() => onCorners(wholePicture.map(([x, y]) => [0.05 + x * 0.9, 0.05 + y * 0.9]))}>
              Crop and straighten
            </button>
            <button type="button" className="button" onClick={() => onStraighten([...wholePicture.slice(3), ...wholePicture.slice(0, 3)])}>
              Turn
            </button>
          </div>
        </>
      )}

      <button type="button" className="button" disabled={!open} onClick={() => onCopy(open!)}>
        Make a copy to try changes on
      </button>

      <button type="button" className="button main" disabled={!plan} onClick={onNext}>
        Check the rooms
      </button>
    </section>
  )
}
