const paths = {
  add: 'M10 4v12M4 10h12',
  check: 'M4 10.5l4 4 8-9',
  down: 'M10 4v12M5 11l5 5 5-5',
  pause: 'M7 4.5v11M13 4.5v11',
  play: 'M6.5 4v12l10-6z',
  remove: 'M5 5l10 10M15 5L5 15',
  up: 'M10 16V4M5 9l5-5 5 5',
  undo: 'M7 4L3.5 7.5 7 11M4 7.5h7.5a4.5 4.5 0 010 9H8',
}

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
