const paths = {
  add: 'M10 4v12M4 10h12',
  check: 'M4 10.5l4 4 8-9',
  remove: 'M5 5l10 10M15 5L5 15',
  undo: 'M7 4L3.5 7.5 7 11M4 7.5h7.5a4.5 4.5 0 010 9H8',
}

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
