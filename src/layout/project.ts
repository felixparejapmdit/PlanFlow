import type { Box } from '../plan/findRoom.ts'

export interface Room {
  id: number
  box: Box
  /** Where the user tapped, in picture pixels. */
  tap: [x: number, y: number]
  /** False until the user says the edges are right. */
  approved: boolean
}

/** What the user has done on one plan. */
export interface Work {
  rooms: Room[]
  selected?: number
  message: string
}

export const noWork: Work = { rooms: [], message: '' }

/** How much two boxes cover each other, from 0 to 1. */
function overlap(a: Box, b: Box) {
  const area = (box: Box) => Math.max(0, box[2] - box[0]) * Math.max(0, box[3] - box[1])
  const shared = area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])])
  return shared / (area(a) + area(b) - shared)
}

/** Adds the room a tap found, unless it's one the user already has. */
export function placeRoom(work: Work, tap: Room['tap'], box: Box | null): Work {
  if (!box) {
    return { ...work, message: 'No room found there. Tap an open spot inside a room, away from walls and lettering.' }
  }
  const same = work.rooms.find((room) => overlap(room.box, box) > 0.7)
  if (same) return { ...work, selected: same.id, message: `That is room ${same.id} again.` }
  const id = Math.max(0, ...work.rooms.map((room) => room.id)) + 1
  return {
    rooms: [...work.rooms, { id, box, tap, approved: false }],
    selected: id,
    message: `Room ${id} found. Check that its edges follow the walls.`,
  }
}
