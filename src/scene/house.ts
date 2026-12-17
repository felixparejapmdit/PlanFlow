import { roomName, throughWall, wallThickness, type Layout, type Opening } from '../layout/project.ts'
import { metresPerPixel } from '../layout/size.ts'
import type { Box } from '../plan/findRoom.ts'

// The house in metres, measured from its middle: x runs to the right on the plan, z down the plan, and y up.

export const ceiling = 2.6
export const head = 2.1 // the top of every door, window and gap

const words = {
  bathroom: /bath|toilet|shower|\bw\.?c\b|en.?suite|powder/i,
  kitchen: /kitchen|scullery/i,
  living: /living|lounge|sitting|family|parlou?r/i,
  dining: /dining|breakfast/i,
  bedroom: /bed|chamber|nursery|guest/i,
  office: /office|study|library|\bden\b/i,
  laundry: /laundry|utility/i,
  closet: /closet|\bcl\b|wardrobe|pantry|storage|store/i,
  hall: /hall|entr|corridor|passage|landing|vestibule|foyer/i,
}
export type Kind = keyof typeof words | 'other'

/** What a room is for, going by its name. */
export const kindOf = (name: string) => (Object.keys(words) as (keyof typeof words)[]).find((kind) => words[kind].test(name)) ?? 'other'

export interface Space {
  id: number
  name: string
  kind: Kind
  box: Box
}

/** A door, window or gap: the piece of wall it takes away, and from what height. */
export interface Hole {
  id: number
  kind: Opening['kind']
  room: number
  side: number
  box: Box
  sill: number
  /** The room on the other side. */
  next?: number
  /** Nothing to walk into on the other side, so a door stays shut. */
  closed: boolean
  /** Leads outdoors. */
  out: boolean
}

export interface House {
  spaces: Space[]
  holes: Hole[]
  thick: number
  /** Lines that cut the house into blocks. `solid` says which blocks are wall, and `area` which space each column is in. */
  xs: number[]
  ys: number[]
  zs: number[]
  solid: Uint8Array
  area: Int16Array
  /** How the picture of the plan lies under the house: metres per pixel, and the pixel under the middle. */
  scale: number
  middle: [x: number, y: number]
}

/** Edges that almost line up are meant to, so walls get no small steps. Rooms that almost touch become one open space. */
function lineUp(boxes: Box[]) {
  const lined = boxes.map((box): Box => [...box])
  for (const side of [0, 1, 2, 3]) {
    const order = [...lined].sort((a, b) => a[side] - b[side])
    for (let from = 0, to = 1; from < order.length; from = to++) {
      while (to < order.length && order[to][side] - order[to - 1][side] < 0.08) to++
      const group = order.slice(from, to)
      const at = group.reduce((sum, box) => sum + box[side], 0) / group.length
      for (const box of group) box[side] = at
    }
  }
  for (const box of lined) {
    for (const side of [0, 1]) {
      const touching = lined.find((other) => Math.abs(other[side + 2] - box[side]) < 0.06)
      if (touching) box[side] = touching[side + 2]
    }
  }
  return lined
}

export const isIn = ([left, top, right, bottom]: Box, x: number, z: number) => x > left && x < right && z > top && z < bottom

const grown = ([left, top, right, bottom]: Box, by: number): Box => [left - by, top - by, right + by, bottom + by]

/** The places where blocks begin and end, with some air around the house. */
function lines(places: number[]) {
  const sorted = [...places].sort((a, b) => a - b)
  return [sorted[0] - 1, ...sorted.filter((at, i) => i === 0 || at - sorted[i - 1] > 0.001), sorted[sorted.length - 1] + 1]
}

/** Which block a position is in. */
export function blockAt(lines: number[], at: number) {
  let i = 0
  while (i < lines.length - 2 && at >= lines[i + 1]) i++
  return i
}

/** A spot in picture pixels, as a place in the house. */
export const toHouse = ({ scale, middle }: House, [x, y]: [number, number]): [x: number, z: number] => [(x - middle[0]) * scale, (y - middle[1]) * scale]
/** A place in the house, as a spot in picture pixels. */
export const toPicture = ({ scale, middle }: House, [x, z]: [number, number]): [x: number, y: number] => [x / scale + middle[0], z / scale + middle[1]]

export const isSolid = ({ xs, ys, zs, solid }: House, x: number, y: number, z: number) =>
  solid[(blockAt(zs, z) * (ys.length - 1) + blockAt(ys, y)) * (xs.length - 1) + blockAt(xs, x)] > 0

/** Works out the house from the rooms and openings alone. Walls are whatever is left between and around the rooms. */
export function buildHouse(layout: Layout): House {
  const scale = metresPerPixel(layout)
  const ends = [0, 1, 2, 3].map((side) => Math[side < 2 ? 'min' : 'max'](...layout.rooms.map(({ box }) => box[side])))
  const middle: [number, number] = [(ends[0] + ends[2]) / 2, (ends[1] + ends[3]) / 2]
  const metres = (pixels: number, axis: number) => (pixels - middle[axis]) * scale

  const boxes = lineUp(layout.rooms.map(({ box }) => box.map((at, side) => metres(at, side % 2)) as Box))
  const spaces = layout.rooms.map((room, i): Space => ({ id: room.id, name: roomName(room), kind: kindOf(room.name ?? ''), box: boxes[i] }))
  const thick = Math.min(0.35, Math.max(0.1, wallThickness(layout) * scale))

  const holes = layout.openings.flatMap((opening): Hole[] => {
    const { id, kind, room, side } = opening
    const here = spaces.find((space) => space.id === room)!
    const next = spaces.find((space) => space.id === throughWall(layout, opening).next?.id)
    const along = side % 2 ? 0 : 1
    const from = Math.max(metres(opening.from, along), here.box[along], next?.box[along] ?? -Infinity)
    const to = Math.min(metres(opening.to, along), here.box[along + 2], next?.box[along + 2] ?? Infinity)
    const depth = next ? Math.abs(next.box[(side + 2) % 4] - here.box[side]) : thick
    if (to - from < 0.3 || depth < 0.01) return []
    const box: Box = side % 2 ? [from, here.box[side], to, here.box[side]] : [here.box[side], from, here.box[side], to]
    box[side] += side < 2 ? -depth : depth
    const wet = here.kind === 'kitchen' || here.kind === 'bathroom' || here.kind === 'laundry'
    const sill = kind === 'window' ? (wet ? 1.1 : 0.75) : 0
    return [{ id, kind, room, side, box, sill, next: next?.id, closed: !next && kind === 'door', out: false }]
  })

  const axis = (at: 0 | 1) =>
    lines([...spaces.flatMap(({ box }) => [box[at], box[at + 2], box[at] - thick, box[at + 2] + thick]), ...holes.flatMap(({ box }) => [box[at], box[at + 2]])])
  const [xs, zs] = [axis(0), axis(1)]
  const ys = [...new Set([0, ...holes.map(({ sill }) => sill), head, ceiling])].sort((a, b) => a - b)
  const [across, up, down] = [xs.length - 1, ys.length - 1, zs.length - 1]
  const centre = (lines: number[], i: number) => (lines[i] + lines[i + 1]) / 2

  const area = new Int16Array(across * down)
  const outside: number[] = [0]
  for (let i = 0; i < area.length; i++) {
    const [x, z] = [centre(xs, i % across), centre(zs, Math.floor(i / across))]
    const inside = spaces.findIndex(({ box }) => isIn(box, x, z))
    area[i] = inside >= 0 ? inside : spaces.some(({ box }) => isIn(grown(box, thick), x, z)) ? -2 : -1 // -2 is wall
  }
  // Space that walls close off on all sides wasn't traced, such as a closet. It's filled in, so it doesn't look like a hole.
  const reached = new Uint8Array(area.length)
  while (outside.length) {
    const i = outside.pop()!
    if (reached[i] || area[i] !== -1) continue
    reached[i] = 1
    if (i % across > 0) outside.push(i - 1)
    if (i % across < across - 1) outside.push(i + 1)
    if (i >= across) outside.push(i - across)
    if (i < area.length - across) outside.push(i + across)
  }
  for (let i = 0; i < area.length; i++) if (area[i] === -1 && !reached[i]) area[i] = -2

  const open = holes.filter((hole) => {
    if (hole.next !== undefined) return true
    const beyond = hole.box.map((at, side) => at + (side === hole.side ? (side < 2 ? -0.05 : 0.05) : 0)) as Box
    const [x, z] = hole.side % 2 ? [(beyond[0] + beyond[2]) / 2, beyond[hole.side]] : [beyond[hole.side], (beyond[1] + beyond[3]) / 2]
    hole.out = area[blockAt(zs, z) * across + blockAt(xs, x)] === -1
    if (!hole.out) hole.closed = true
    return hole.out || hole.kind !== 'window' // a window has to look out on something
  })

  const solid = new Uint8Array(across * up * down)
  for (let iz = 0; iz < down; iz++) {
    for (let ix = 0; ix < across; ix++) {
      if (area[iz * across + ix] !== -2) continue
      const hole = open.find(({ box }) => isIn(box, centre(xs, ix), centre(zs, iz)))
      for (let iy = 0; iy < up; iy++) {
        const y = centre(ys, iy)
        if (!hole || y < hole.sill || y > head) solid[(iz * up + iy) * across + ix] = 1
      }
    }
  }
  return { spaces, holes: open, thick, xs, ys, zs, solid, area, scale, middle }
}
