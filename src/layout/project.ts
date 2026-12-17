import type { FoundOpening } from '../plan/findOpenings.ts'
import type { Box } from '../plan/findRoom.ts'
import type { Piece } from '../scene/furniture.ts'

export interface Room {
  id: number
  name?: string
  box: Box
  /** Where the user tapped, in picture pixels. */
  tap: [x: number, y: number]
  /** False until the user says the edges are right. */
  approved: boolean
}

/** A door, window or gap in one side of a room. It goes straight through the wall, to the next room or outside. */
export interface Opening extends FoundOpening {
  id: number
  room: number
  approved: boolean
}

/** Everything the user has made out of one plan. Saved on the device, and one entry per change in the undo list. */
export interface Layout {
  rooms: Room[]
  openings: Opening[]
  /** Metres per picture pixel, once the user has typed a size they know. */
  scale?: number
  /** The rooms to walk through, and where to stop in them in picture pixels. Without it PlanFlow plans the walk. */
  walk?: { room: number; at?: Room['tap'] }[]
  /** The style of the house. */
  look?: string
  /** The furniture of rooms that people furnished themselves, by the number of the room. PlanFlow does the others. */
  furniture?: Record<number, Piece[]>
}

export const emptyLayout: Layout = { rooms: [], openings: [] }

export interface Project {
  id: string
  name: string
  /** The address of a sample, or the user's own picture as a JPEG. */
  picture: string | ArrayBuffer
  layout: Layout
  earlier: Layout[]
  /** The chosen room, or the chosen opening while those are being checked. */
  selected?: number
  /** The last tap that found no room, which is where the user may want to draw one. */
  missed?: Room['tap']
  message: string
}

export const roomName = ({ id, name }: Room) => name || `Room ${id}`

/** How much two boxes cover each other, from 0 to 1. */
function overlap(a: Box, b: Box) {
  const area = (box: Box) => Math.max(0, box[2] - box[0]) * Math.max(0, box[3] - box[1])
  const shared = area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])])
  return shared && shared / (area(a) + area(b) - shared)
}

/** The room at a spot. Where two overlap, the one found last lies on top. */
export const roomAt = ({ rooms }: Layout, [x, y]: Room['tap']) =>
  rooms.findLast(({ box: [left, top, right, bottom] }) => x > left && x < right && y > top && y < bottom)

const nextId = (items: { id: number }[]) => Math.max(0, ...items.map(({ id }) => id)) + 1

/** The room behind one stretch of a room's side, and how far away it is. */
function behind({ rooms }: Layout, room: Room, side: number, from: number, to: number) {
  const ends = side % 2 ? [0, 2] : [1, 3]
  const longest = Math.max(...rooms.flatMap(({ box }) => [box[2] - box[0], box[3] - box[1]]))
  return rooms
    .filter((other) => other !== room && Math.min(other.box[ends[1]], to) - Math.max(other.box[ends[0]], from) > (to - from) / 2)
    .map((other) => ({ other, gap: (other.box[(side + 2) % 4] - room.box[side]) * (side < 2 ? -1 : 1) }))
    .filter(({ gap }) => gap > -longest / 50 && gap < longest / 8)
    .sort((a, b) => a.gap - b.gap)[0]
}

/** How thick the walls are in this layout: the usual distance between two rooms that face each other. */
export function wallThickness(layout: Layout) {
  const gaps = layout.rooms.flatMap((room) =>
    [0, 1, 2, 3].flatMap((side) => {
      const near = behind(layout, room, side, room.box[side % 2 ? 0 : 1], room.box[side % 2 ? 2 : 3])
      return near && near.gap > 1 ? [near.gap] : []
    }),
  )
  const longest = Math.max(1, ...layout.rooms.flatMap(({ box }) => [box[2] - box[0], box[3] - box[1]]))
  return gaps.sort((a, b) => a - b)[gaps.length >> 1] ?? longest / 25
}

/** The piece of wall an opening takes away, and the room on the other side. */
export function throughWall(layout: Layout, { room: id, side, from, to }: Omit<Opening, 'id' | 'kind' | 'approved'>) {
  const room = layout.rooms.find((one) => one.id === id)!
  const next = behind(layout, room, side, from, to)
  const depth = Math.max(0, next?.gap ?? wallThickness(layout)) * (side < 2 ? -1 : 1)
  const box: Box = side % 2 ? [from, room.box[side], to, room.box[side]] : [room.box[side], from, room.box[side], to]
  box[side] += depth
  return { box, room, next: next?.other }
}

/** Adds what the reader found around a room, instead of earlier suggestions. What the user approved stays. */
export function suggest(layout: Layout, room: number, found: FoundOpening[]): Layout {
  const openings = layout.openings.filter((one) => one.room !== room || one.approved)
  for (const one of found) {
    const { box } = throughWall(layout, { ...one, room })
    const known = openings.some((other) => overlap(throughWall(layout, other).box, box) > 0.2) // seen from the other side
    if (!known && box[2] - box[0] > 1 && box[3] - box[1] > 1) openings.push({ ...one, id: nextId(openings), room, approved: false })
  }
  return { ...layout, openings }
}

const counted = (many: number, word: string) => `${many} ${word}${many === 1 ? '' : 's'}`

/** Adds the room a tap found. A tap on a room the user already has selects that room instead. */
export function placeRoom(project: Project, [x, y]: Room['tap'], box: Box | null, found: FoundOpening[]): Project {
  const { rooms } = project.layout
  const same = roomAt(project.layout, [x, y]) ?? rooms.find((room) => box && overlap(room.box, box) > 0.7)
  if (same) {
    return { ...project, selected: same.id, message: `${roomName(same)} selected. Drag any edge that's off its wall.` }
  }
  if (!box) {
    return { ...project, missed: [x, y], message: 'No room found there. Tap an open spot away from walls and lettering, or draw the room yourself.' }
  }
  const id = nextId(rooms)
  const layout = { ...project.layout, rooms: [...rooms, { id, box, tap: [x, y], approved: false } satisfies Room] }
  const windows = found.filter((one) => one.kind === 'window').length
  return {
    ...project,
    layout: suggest(layout, id, found),
    selected: id,
    missed: undefined,
    message: `Room ${id} found, with ${counted(found.length - windows, 'door')} and ${counted(windows, 'window')}. Drag any edge that's off its wall.`,
  }
}

export function removeRoom({ rooms, openings, walk, furniture, ...rest }: Layout, id: number): Layout {
  const { [id]: _, ...others } = furniture ?? {}
  return {
    ...rest,
    furniture: furniture && others,
    rooms: rooms.filter((room) => room.id !== id),
    openings: openings.filter(({ room }) => room !== id),
    walk: walk?.filter(({ room }) => room !== id),
  }
}

/** Selects the opening at a spot, or adds one to the wall there. `reach` is how far off the tap may be. */
export function tapWall(project: Project, [x, y]: Room['tap'], reach: number): Project {
  const { layout } = project
  const off = ([left, top, right, bottom]: Box) => Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom))
  const nearest = layout.openings.map((one) => ({ one, far: off(throughWall(layout, one).box) })).sort((a, b) => a.far - b.far)[0]
  if (nearest?.far < reach) return { ...project, selected: nearest.one.id, message: '' }

  const wall = layout.rooms
    .flatMap((room) =>
      [0, 1, 2, 3].map((side) => {
        const whole = { room: room.id, side, from: room.box[side % 2 ? 0 : 1], to: room.box[side % 2 ? 2 : 3] }
        return { ...whole, far: off(throughWall(layout, whole).box) }
      }),
    )
    .sort((a, b) => a.far - b.far)[0]
  if (!wall || wall.far > reach) return { ...project, message: 'No wall there. Tap on a wall next to one of your rooms.' }

  const { far: _, ...side } = wall
  const widths = layout.openings.filter(({ kind }) => kind !== 'gap').map(({ from, to }) => to - from)
  const usual = widths.sort((a, b) => a - b)[widths.length >> 1] ?? wallThickness(layout) * 4
  const width = Math.min(usual, wall.to - wall.from)
  const from = Math.round(Math.min(Math.max((wall.side % 2 ? x : y) - width / 2, wall.from), wall.to - width))
  const opening: Opening = {
    ...side,
    id: nextId(layout.openings),
    from,
    to: Math.round(from + width),
    kind: throughWall(layout, { ...side, from, to: from + width }).next ? 'door' : 'window',
    approved: true, // the user put it there
  }
  return {
    ...project,
    layout: { ...layout, openings: [...layout.openings, opening] },
    selected: opening.id,
    message: `${opening.kind === 'door' ? 'Door' : 'Window'} added. Drag its ends to fit.`,
  }
}

/** A box with one side moved. It stays inside the limits, and at least as wide as the smallest. */
export function moveSide(box: Box, side: number, to: number, limits: Box, smallest: number): Box {
  const opposite = box[(side + 2) % 4]
  const moved: Box = [...box]
  moved[side] = Math.round(
    side < 2 ? Math.max(limits[side], Math.min(to, opposite - smallest)) : Math.min(limits[side], Math.max(to, opposite + smallest)),
  )
  return moved
}

/** Adds a room for the user to shape by hand, around the last tap that found nothing or in the middle of the plan. */
export function drawRoom(project: Project, { width, height }: { width: number; height: number }): Project {
  const { rooms } = project.layout
  const [x, y] = project.missed ?? [width / 2, height / 2]
  const half = Math.max(width, height) / 14
  const box = [x - half, y - half, x + half, y + half].map((at, side) =>
    Math.round(Math.min(Math.max(at, 0), side % 2 ? height : width)),
  ) as Box
  const id = nextId(rooms)
  return {
    ...project,
    layout: { ...project.layout, rooms: [...rooms, { id, box, tap: [x, y], approved: false }] },
    selected: id,
    missed: undefined,
    message: `Room ${id} added. Drag its four edges onto the walls.`,
  }
}

export const sideNames = ['left', 'top', 'right', 'bottom'] // in the order of Box

/** What an opening is and where it leads, such as "Door, Kitchen to Hall". */
export function openingName(layout: Layout, opening: Opening) {
  const { room, next } = throughWall(layout, opening)
  const kind = { door: 'Door', window: 'Window', gap: 'Gap' }[opening.kind]
  return { kind, place: `${roomName(room)}${next ? ` to ${roomName(next)}` : `, ${sideNames[opening.side]} wall`}` }
}
