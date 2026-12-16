import { useEffect, useState } from 'react'

const schemes: Record<string, string> = { Device: 'light dark', Light: 'light', Dark: 'dark' }

/** Some browsers refuse storage altogether, and the app should still open then. */
function remembered() {
  try {
    return localStorage.getItem('theme') ?? 'Device'
  } catch {
    return 'Device'
  }
}

export function ThemeSwitch() {
  const [theme, setTheme] = useState(remembered)

  useEffect(() => {
    document.documentElement.style.colorScheme = schemes[theme] ?? schemes.Device
    try {
      localStorage.setItem('theme', theme)
    } catch {
      // The choice still works until the page closes.
    }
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
