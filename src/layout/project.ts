import type { Box } from '../plan/findRoom.ts'

export interface Room {
  id: number
  box: Box
  /** Where the user tapped, in picture pixels. */
  tap: [x: number, y: number]
  /** False until the user says the edges are right. */
  approved: boolean
}

/** One floor plan and what the user has done on it. */
export interface Project {
  id: string
  name: string
  /** The address of a sample, or the user's own picture as a JPEG. */
  picture: string | ArrayBuffer
  rooms: Room[]
  selected?: number
  message: string
}

/** How much two boxes cover each other, from 0 to 1. */
function overlap(a: Box, b: Box) {
  const area = (box: Box) => Math.max(0, box[2] - box[0]) * Math.max(0, box[3] - box[1])
  const shared = area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])])
  return shared / (area(a) + area(b) - shared)
}

/** Adds the room a tap found. A tap on a room the user already has selects that room instead. */
export function placeRoom(project: Project, [x, y]: Room['tap'], box: Box | null): Project {
  const { rooms } = project
  const same =
    rooms.findLast(({ box: [left, top, right, bottom] }) => x > left && x < right && y > top && y < bottom) ??
    rooms.find((room) => box && overlap(room.box, box) > 0.7)
  if (same) {
    return { ...project, selected: same.id, message: `Room ${same.id} selected. Drag any edge that's off its wall.` }
  }
  if (!box) {
    return { ...project, message: 'No room found there. Tap an open spot inside a room, away from walls and lettering.' }
  }
  const id = Math.max(0, ...rooms.map((room) => room.id)) + 1
  return {
    ...project,
    rooms: [...rooms, { id, box, tap: [x, y], approved: false }],
    selected: id,
    message: `Room ${id} found. Drag any edge that's off its wall.`,
  }
}

/** A box with one side moved. It stays inside the picture, and wide enough to be a room. */
export function moveSide(box: Box, side: number, to: number, { width, height }: { width: number; height: number }): Box {
  const smallest = Math.max(width, height) / 50
  const opposite = box[(side + 2) % 4]
  const moved: Box = [...box]
  moved[side] = Math.round(
    side < 2
      ? Math.max(0, Math.min(to, opposite - smallest))
      : Math.min(side === 2 ? width : height, Math.max(to, opposite + smallest)),
  )
  return moved
}
