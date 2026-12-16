import { samples } from '../plan/samples.ts'
import type { Source } from './App.tsx'
import { Icon } from './Icon.tsx'

interface Props {
  source: Source
  own?: Source
  ready: boolean
  onChoose: (source: Source) => void
  onAdd: (file: File) => void
  onNext: () => void
}

export function PlanStep({ source, own, ready, onChoose, onAdd, onNext }: Props) {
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

      <fieldset className="plans">
        <legend>{own ? 'Choose a plan' : 'Or try a plan from 1921'}</legend>
        {[...(own ? [own] : []), ...samples].map((choice) => (
          <label key={choice === own ? 'own' : choice.name}>
            <input type="radio" name="plan" checked={source === choice} onChange={() => onChoose(choice)} />
            <span>{choice.name}</span>
            <Icon name="check" />
          </label>
        ))}
      </fieldset>

      <button type="button" className="button main" disabled={!ready} onClick={onNext}>
        Check the rooms
      </button>
    </section>
  )
}
