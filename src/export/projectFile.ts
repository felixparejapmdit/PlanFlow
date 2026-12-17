import type { Layout, Opening, Project, Room } from '../layout/project.ts'
import { sizes, type Piece } from '../scene/furniture.ts'
import { looks } from '../scene/looks.ts'

// The project file keeps one plan and everything made of it. Other tools can read and write it too: see docs/FILE-FORMAT.md.
const version = 1
export const longestName = 80

/** Why a project file can't be opened, in words for the person opening it. */
export class Unopenable extends Error {}

/** The picture of a plan as bytes: samples are fetched, the user's own are at hand. */
export const bytesOf = async (picture: Project['picture']) => (typeof picture === 'string' ? (await fetch(picture)).arrayBuffer() : picture)

export function writeProject(name: string, picture: ArrayBuffer, { rooms, openings, scale, walk, look, furniture }: Layout) {
  const bytes = new Uint8Array(picture)
  let text = ''
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  const layout = { rooms, openings, scale, walk, look, furniture }
  return JSON.stringify({ format: 'planflow', version, name, picture: `data:image/jpeg;base64,${btoa(text)}`, layout })
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isPoint = (value: unknown): value is [number, number] => Array.isArray(value) && value.length === 2 && value.every(isNumber)
const isSide = (value: unknown): value is number => [0, 1, 2, 3].includes(value as number)

function has(condition: unknown, what: string): asserts condition {
  if (!condition) throw new Unopenable(`This project file is damaged: ${what}.`)
}

/** Reads a project file, and keeps only what PlanFlow understands of it. Anything wrong stops it with an Unopenable. */
export function readProject(text: string): { name: string; picture: Blob; layout: Layout } {
  let file
  try {
    file = JSON.parse(text)
  } catch {
    has(!/^\s*\{\s*"format"\s*:\s*"planflow"/.test(text), 'part of it is missing')
  }
  if (file?.format !== 'planflow') {
    throw new Unopenable("This file isn't a PlanFlow project. Choose a picture of a plan, or a project file saved in PlanFlow.")
  }
  if (file.version > version) {
    throw new Unopenable('This project was saved by a newer PlanFlow. Reload this page to update PlanFlow, then add the file again.')
  }
  has(file.version === version, 'its version number is wrong')
  has(typeof file.name === 'string' && file.name.trim(), 'it has no name')

  const picture = typeof file.picture === 'string' ? /^data:(image\/(?:jpeg|png|webp));base64,/.exec(file.picture) : null
  has(picture, 'its picture is missing')
  let bytes: Uint8Array<ArrayBuffer> | undefined
  try {
    const binary = atob(file.picture.slice(picture[0].length))
    bytes = new Uint8Array(binary.length)
    for (let at = 0; at < binary.length; at++) bytes[at] = binary.charCodeAt(at)
  } catch {
    // reported just below
  }
  has(bytes?.length, "its picture can't be read")

  const { layout } = file
  has(Array.isArray(layout?.rooms) && Array.isArray(layout.openings), 'its rooms are missing')
  const rooms: Room[] = layout.rooms.map((room: Partial<Room> | null, index: number) => {
    const { id, name, box, tap, approved } = room ?? {}
    const which = `room ${index + 1}`
    has(Number.isInteger(id) && id! > 0, `${which} has no number`)
    has(name === undefined || typeof name === 'string', `${which} has a wrong name`)
    has(Array.isArray(box) && box.length === 4 && box.every(isNumber) && box[0] < box[2] && box[1] < box[3], `${which} has wrong edges`)
    has(isPoint(tap) && typeof approved === 'boolean', `${which} is incomplete`)
    return { id: id!, name, box: box!, tap: tap!, approved: approved! }
  })
  const ids = new Set(rooms.map(({ id }) => id))
  has(ids.size === rooms.length, 'two rooms have the same number')

  const openings: Opening[] = layout.openings.map((one: Partial<Opening> | null, index: number) => {
    const { id, room, side, from, to, kind, approved } = one ?? {}
    const which = `opening ${index + 1}`
    has(Number.isInteger(id) && ids.has(room!), `${which} isn't in a room`)
    has(isSide(side) && isNumber(from) && isNumber(to) && from < to, `${which} isn't on a wall`)
    has(['door', 'window', 'gap'].includes(kind!) && typeof approved === 'boolean', `${which} is incomplete`)
    return { id: id!, room: room!, side: side!, from: from!, to: to!, kind: kind!, approved: approved! }
  })
  has(new Set(openings.map(({ id }) => id)).size === openings.length, 'two openings have the same number')

  const { scale, walk, look, furniture } = layout
  has(scale === undefined || (isNumber(scale) && scale > 0), 'its size is wrong')
  has(walk === undefined || (Array.isArray(walk) && walk.every((stop) => ids.has(stop?.room) && (stop.at === undefined || isPoint(stop.at)))), 'its walk is wrong')
  has(look === undefined || looks.some(({ id }) => id === look), "its style isn't one PlanFlow knows")
  const isPiece = (piece: Piece | null) =>
    Object.hasOwn(sizes, piece?.model ?? '') && [piece!.x, piece!.y, piece!.z].every(isNumber) && isSide(piece!.turn)
  const furnished: [string, Piece[]][] = furniture === undefined ? [] : Object.entries(furniture)
  has(furniture === undefined || (furniture !== null && typeof furniture === 'object' && !Array.isArray(furniture)), 'its furniture is wrong')
  for (const [room, pieces] of furnished) {
    has(ids.has(Number(room)) && Array.isArray(pieces) && pieces.every(isPiece), `the furniture of room ${room} is wrong`)
  }

  return {
    name: file.name.trim().slice(0, longestName),
    picture: new Blob([bytes], { type: picture[1] }),
    layout: {
      rooms,
      openings,
      scale,
      walk: walk?.map(({ room, at }: { room: number; at?: Room['tap'] }) => (at ? { room, at } : { room })),
      look,
      furniture: furniture && Object.fromEntries(furnished.map(([room, pieces]) => [room, pieces.map(({ model, x, y, z, turn }) => ({ model, x, y, z, turn }))])),
    },
  }
}
