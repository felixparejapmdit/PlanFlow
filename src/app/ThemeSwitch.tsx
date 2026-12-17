import { useEffect } from 'react'
import { useRemembered } from '../storage/useRemembered.ts'

const schemes: Record<string, string> = { Device: 'light dark', Light: 'light', Dark: 'dark' }

export function ThemeSwitch() {
  const [theme, setTheme] = useRemembered<string>('theme', 'Device')

  useEffect(() => {
    document.documentElement.style.colorScheme = schemes[theme] ?? schemes.Device
  }, [theme])

  return (
    <label className="theme">
      Theme
      <select value={theme} onChange={(event) => setTheme(event.target.value)}>
        {Object.keys(schemes).map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
    </label>
  )
}
