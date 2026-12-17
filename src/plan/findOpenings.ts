import type { Box, PreparedPlan } from './findRoom.ts'

/** A break in the wall beside a room, in picture pixels along that side. */
export interface FoundOpening {
  side: number
  from: number
  to: number
  kind: 'door' | 'window' | 'gap'
}

const middle = (numbers: number[]) => numbers.sort((a, b) => a - b)[numbers.length >> 1]

/** The doors, windows and wide gaps around a room: wherever a filled-in wall is interrupted. */
export function findOpenings(plan: PreparedPlan, box: Box): FoundOpening[] {
  return [0, 1, 2, 3].flatMap((side) => alongSide(plan, box, side))
}

function alongSide({ width, height, size, wall, gray, ink }: PreparedPlan, box: Box, side: number): FoundOpening[] {
  const flat = side % 2 === 1
  const outward = side < 2 ? -1 : 1
  const start = box[flat ? 0 : 1]
  const length = box[flat ? 2 : 3] - start
  /** Where a pixel beside the room is in the picture: so far along the side, and so deep into the wall. */
  const pixel = (along: number, deep: number) => {
    const line = box[side] + outward * deep
    if (line < 0 || line >= (flat ? height : width)) return -1 // off the picture, where nothing is drawn
    return flat ? line * width + start + along : (start + along) * width + line
  }

  // Look at every solid piece of wall along this side. What most of them agree on is where the whole wall is.
  const slack = Math.ceil(size / 60)
  const starts: number[] = []
  const ends: number[] = []
  const walls: number[] = []
  const floors: number[] = []
  for (let along = 0; along < length; along++) {
    for (let deep = -slack; deep < 0; deep += 3) if (pixel(along, deep) >= 0) floors.push(gray[pixel(along, deep)])
    for (let deep = -slack; deep <= slack; deep++) {
      if (!ink[pixel(along, deep)]) continue
      const from = deep
      while (deep < 3 * wall && ink[pixel(along, deep)]) deep++
      if (deep - from < wall / 2 || deep - from > wall * 2) continue
      starts.push(from)
      ends.push(deep)
      walls.push(gray[pixel(along, (from + deep) >> 1)])
      break
    }
  }
  if (starts.length < length / 25) return [] // no solid wall here to compare with
  const near = middle(starts)
  const far = middle(ends)
  const thick = far - near
  const black = middle(walls)
  const white = middle(floors)
  if (white - black < 10) return []

  /** How dark a pixel is, from 0 for the floor to 1 for the wall. */
  const dark = (along: number, deep: number) =>
    Math.min(1, Math.max(0, (white - (gray[pixel(along, deep)] ?? white)) / (white - black)))
  const darkness = (from: number, to: number) =>
    Array.from({ length }, (_, along) => {
      let sum = 0
      for (let deep = from; deep < to; deep++) sum += dark(along, deep)
      return sum / (to - from)
    })
  const blur = thick >> 2
  const isSolid = (levels: number[]) =>
    levels.map((_, along) => {
      const near = levels.slice(Math.max(0, along - blur), along + blur + 1)
      return near.reduce((sum, level) => sum + level, 0) / near.length > 0.6
    })
  const levels = darkness(near, far)
  const solid = isSolid(levels)
  const blocked = isSolid(darkness(far + 2, far + thick))

  const found: FoundOpening[] = []
  const add = (from: number, to: number) => {
    if (to - from < 1.25 * thick) return
    if (blocked.slice(from, to).filter(Boolean).length > 0.6 * (to - from)) return // a fireplace or cupboard set into the wall
    // A window has two or more unbroken lines along it. The dashes that often mark a wide gap are short.
    let longest = 0
    for (let along = from, stretch = 0, hole = 0; along < to; along++) {
      let lines = 0
      for (let deep = near - blur; deep < far + blur; deep++) if (dark(along, deep) > 0.45 && dark(along, deep - 1) <= 0.45) lines++
      if (lines > 1 || levels[along] > 0.45) { // the bars between two panes don't break the lines
        stretch++
        hole = 0
      } else if (++hole > 3) stretch = 0
      longest = Math.max(longest, stretch)
    }
    const kind = longest > 0.45 * (to - from) ? 'window' : to - from > 8 * thick ? 'gap' : 'door'
    found.push({ side, from: start + from, to: start + to, kind })
  }
  let since = -1 // where the current break began
  let again = 0 // how far the wall has been solid again
  for (let along = 0; along <= length; along++) {
    if (along < length && !solid[along]) {
      if (since < 0) since = along
      again = 0
    } else if (since >= 0 && (++again > thick / 2 || along === length)) {
      add(since, along === length ? length - again + 1 : along - again + 1)
      since = -1
      again = 0
    }
  }
  return found
}
