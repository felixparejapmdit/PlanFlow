import type { Layout } from './project.ts'

export type Unit = 'metres' | 'feet'

/**
 * Metres per picture pixel. Until the user types a size they know, this is a guess:
 * a usual door is 80 cm wide, and without doors a usual room is 4 m long.
 */
export function metresPerPixel({ scale, rooms, openings }: Layout) {
  if (scale) return scale
  const usual = (sizes: number[]) => sizes.sort((a, b) => a - b)[sizes.length >> 1]
  const door = usual(openings.filter(({ kind }) => kind === 'door').map(({ from, to }) => to - from))
  return door ? 0.8 / door : 4 / (usual(rooms.map(({ box }) => Math.max(box[2] - box[0], box[3] - box[1]))) ?? 400)
}

/** A length the way plans show it: 3.45, or 11' 4" in feet. */
export function writeLength(metres: number, unit: Unit) {
  if (unit === 'metres') return metres.toFixed(2)
  const inches = Math.round(metres / 0.0254)
  return `${Math.floor(inches / 12)}' ${inches % 12}"`
}

/** Reads a typed length in metres, or in feet as 11' 4", 11 4 or 11.5. Gives nothing when it can't be a room's size. */
export function readLength(text: string, unit: Unit) {
  const [whole, part = 0] = (text.replaceAll(',', '.').match(/\d*\.?\d+/g) ?? []).map(Number)
  const metres = unit === 'metres' ? whole : (whole + part / 12) * 0.3048
  return metres >= 0.3 && metres <= 100 ? metres : undefined
}
