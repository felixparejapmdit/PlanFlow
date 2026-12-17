import { useState, type ComponentProps } from 'react'

interface Props extends Omit<ComponentProps<'input'>, 'value' | 'onChange'> {
  value: string
  onDone: (typed: string) => void
}

/** A text field that passes on what was typed once the user leaves it or presses Enter. Escape brings the old text back. */
export function Field({ value, onDone, ...rest }: Props) {
  const [typed, setTyped] = useState<string>()
  return (
    <input
      type="text"
      {...rest}
      value={typed ?? value}
      onChange={(event) => setTyped(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
        if (event.key === 'Escape') setTyped(undefined)
      }}
      onBlur={() => {
        if (typed !== undefined && typed !== value) onDone(typed)
        setTyped(undefined)
      }}
    />
  )
}
