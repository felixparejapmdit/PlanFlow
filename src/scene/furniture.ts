import { isSolid, type House, type Space } from './house.ts'
import type { Blocker } from './light.ts'

/** Width, height and depth in metres of every piece of furniture. */
export const sizes = {
  armchair: [0.9, 0.78, 0.88], bath: [1.7, 0.58, 0.78], bedDouble: [1.65, 0.95, 2.1], bedSingle: [0.98, 0.9, 2.05], bedside: [0.48, 0.52, 0.42],
  bench: [1.1, 0.5, 0.45], books: [0.3, 0.22, 0.18], bookcase: [1.1, 1.95, 0.36], chair: [0.45, 0.92, 0.5], coatRack: [0.45, 1.75, 0.45],
  coffeeTable: [1.15, 0.42, 0.65], counter: [0.6, 0.92, 0.62], counterDrawers: [0.6, 0.92, 0.62], counterSink: [0.6, 1.02, 0.62], cooker: [0.6, 0.92, 0.62],
  cupboard: [0.6, 0.72, 0.36], desk: [1.4, 0.75, 0.68], deskChair: [0.6, 0.98, 0.6], dryer: [0.6, 0.86, 0.6], floorLamp: [0.4, 1.6, 0.4], fridge: [0.6, 1.85, 0.64],
  hood: [0.6, 0.72, 0.45], laptop: [0.36, 0.24, 0.26], mirror: [0.62, 0.9, 0.06], plant: [0.5, 1.15, 0.5], plantSmall: [0.2, 0.28, 0.2], rug: [2.4, 0.015, 1.7],
  rugRound: [1.8, 0.015, 1.8], shower: [0.9, 2.05, 0.9], sideTable: [1, 0.78, 0.35], sink: [0.6, 0.98, 0.46], sofa: [2.15, 0.78, 0.92], table: [1.7, 0.75, 0.92],
  tableLamp: [0.24, 0.42, 0.24], tableRound: [1.15, 0.75, 1.15], television: [1.25, 0.78, 0.2], televisionCabinet: [1.7, 0.45, 0.42], toilet: [0.4, 0.8, 0.68],
  wardrobe: [1.2, 2.05, 0.58], washer: [0.6, 0.86, 0.6],
} satisfies Record<string, [number, number, number]>
export type Model = keyof typeof sizes

/** Open underneath, so light gets below them. */
const raised = new Set<Model>(['table', 'tableRound', 'desk', 'coffeeTable', 'sideTable', 'chair', 'deskChair'])

/** One piece of furniture, in metres from the middle of its room. It turns in quarters, and at 0 its front faces down the plan. */
export interface Piece {
  model: Model
  x: number
  y: number
  z: number
  turn: number
}

/** Where pieces stand in a group. `x` is along the wall, and `z` how far their backs are from it. */
type Group = [model: Model, x: number, z: number, y?: number, turn?: number][]

const quarter = [1, 0, 3, 2] // the turn that faces away from the left, top, right and bottom wall

/** The space a piece takes up in its room: left, low, top, right, high, bottom. */
export function spaceOf({ model, x, y, z, turn }: Piece) {
  const [wide, high, deep] = sizes[model]
  const [a, b] = turn % 2 ? [deep / 2, wide / 2] : [wide / 2, deep / 2]
  return [x - a, y, z - b, x + a, y + high, z + b]
}

/** Furnishes every room for what its name says it is. Rooms without a name stay nearly empty. */
export const furnish = (house: House) => house.spaces.map((space) => furnishRoom(house, space))

function furnishRoom(house: House, { box, kind }: Space): Piece[] {
  const [wide, deep] = [box[2] - box[0], box[3] - box[1]]
  const [midX, midZ] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
  const pieces: Piece[] = []
  const long = (side: number) => (side % 2 ? wide : deep)
  /** Whether there's wall behind a side of the room, at a distance along it from its middle. */
  const wall = (side: number, along: number, y: number) =>
    side % 2 ? isSolid(house, midX + along, y, box[side] + (side < 2 ? -0.005 : 0.005)) : isSolid(house, box[side] + (side < 2 ? -0.005 : 0.005), y, midZ + along)

  // Doors and gaps, as stretches of a side without wall at the floor. The floor in front of them stays free.
  const ways = [0, 1, 2, 3].flatMap((side) => {
    const found: { side: number; from: number; to: number }[] = []
    for (let at = -long(side) / 2 + 0.025; at < long(side) / 2; at += 0.05) {
      if (wall(side, at, 0.05)) continue
      const last = found[found.length - 1]
      if (last && at - last.to < 0.06) last.to = at + 0.025
      else found.push({ side, from: at - 0.025, to: at + 0.025 })
    }
    return found
  })
  const free = ways.map(({ side, from, to }) => {
    const reach = to - from > 1.6 ? 0.45 : 0.8
    const edge = (side % 2 ? deep : wide) / 2
    const [a, b] = side < 2 ? [-edge, -edge + reach] : [edge - reach, edge]
    return side % 2 ? [from, a, to, b] : [a, from, b, to]
  })

  const fits = (group: Piece[]) => {
    const spaces = group.map(spaceOf)
    const clear = spaces.every(([x0, y0, z0, x1, y1, z1], i) => {
      if (x0 < -wide / 2 - 0.001 || x1 > wide / 2 + 0.001 || z0 < -deep / 2 - 0.001 || z1 > deep / 2 + 0.001) return false
      if (group[i].model.startsWith('rug')) return true
      if (free.some(([a, b, c, d]) => x0 < c && x1 > a && z0 < d && z1 > b)) return false
      if (pieces.map(spaceOf).some(([a, b, c, d, e, f], j) => !pieces[j].model.startsWith('rug') && x0 < d + 0.04 && x1 > a - 0.04 && y0 < e && y1 > b && z0 < f + 0.04 && z1 > c - 0.04)) return false
      // Whatever stands at a wall needs wall behind it, so nothing tall covers a window.
      return [x0 + wide / 2, z0 + deep / 2, wide / 2 - x1, deep / 2 - z1].every((gap, side) => {
        if (gap > 0.2) return true
        const [from, to] = side % 2 ? [x0, x1] : [z0, z1]
        return [0, 0.25, 0.5, 0.75, 1].every((part) => {
          const at = from + 0.02 + (to - from - 0.04) * part
          return [y0 + 0.05, (y0 + y1) / 2, y1 - 0.02].every((y) => wall(side, at, y))
        })
      })
    })
    return clear && passable([...pieces, ...group])
  }

  /** Whether every door still leads to the rest of the room, for someone half a metre wide. */
  const passable = (all: Piece[]) => {
    const [nx, nz] = [Math.ceil(wide / 0.1), Math.ceil(deep / 0.1)]
    const cells = new Uint8Array(nx * nz)
    const fill = ([x0, , z0, x1, , z1]: number[], by: number, value: number) => {
      for (let iz = Math.max(0, Math.ceil((z0 - by + deep / 2) / 0.1 - 0.5)); iz < Math.min(nz, (z1 + by + deep / 2) / 0.1 - 0.5); iz++) {
        for (let ix = Math.max(0, Math.ceil((x0 - by + wide / 2) / 0.1 - 0.5)); ix < Math.min(nx, (x1 + by + wide / 2) / 0.1 - 0.5); ix++) cells[iz * nx + ix] = value
      }
    }
    for (const piece of all) if (!piece.model.startsWith('rug') && piece.y < 1.4) fill(spaceOf(piece), 0.24, 1)
    const open = cells.reduce((sum, cell) => sum + (cell ? 0 : 1), 0)
    const starts = ways.map(({ side, from, to }) => {
      const edge = 0.35
      const [ix, iz] = side % 2 ? [(from + to + wide) / 0.2, side === 1 ? edge / 0.1 : nz - edge / 0.1] : [side === 0 ? edge / 0.1 : nx - edge / 0.1, (from + to + deep) / 0.2]
      return Math.min(nz - 1, Math.floor(iz)) * nx + Math.min(nx - 1, Math.floor(ix))
    })
    if (!starts.length) return true
    const queue = [starts[0]]
    let reached = 0
    while (queue.length) {
      const i = queue.pop()!
      if (cells[i]) continue
      cells[i] = 2
      reached++
      if (i % nx) queue.push(i - 1)
      if (i % nx < nx - 1) queue.push(i + 1)
      if (i >= nx) queue.push(i - nx)
      if (i < cells.length - nx) queue.push(i + nx)
    }
    return starts.every((i) => cells[i] === 2) && reached > open * 0.7
  }

  /** A group turned to stand at a side of the room, or around a spot in it. */
  const stand = (group: Group, side: number, along: number, off = 0): Piece[] => {
    const turn = quarter[side]
    const [cos, sin] = [[1, 0], [0, 1], [-1, 0], [0, -1]][turn]
    const [ox, oz] = [side % 2 ? along : side ? wide / 2 - off : off - wide / 2, side % 2 ? (side === 1 ? off - deep / 2 : deep / 2 - off) : along]
    return group.map(([model, x, back, y = 0, own = 0]) => {
      const z = back + (own % 2 ? sizes[model][0] : sizes[model][2]) / 2
      return { model, x: ox + cos * x + sin * z, y, z: oz - sin * x + cos * z, turn: (turn + own) % 4 }
    })
  }

  type Wish = 'middle' | 'corner' | 'window' | 'away'
  const windowAt = (side: number, along: number) => wall(side, along, 0.05) && !wall(side, along, 1.6)
  /** Puts a group at the best spot along a wall, and says whether there was one. */
  const place = (group: Group, wish: Wish, off = 0.02) => {
    let best: { score: number; group: Piece[] } | undefined
    for (const side of [0, 1, 2, 3]) {
      const half = long(side) / 2
      const reach = Math.max(...group.map(([model, x]) => Math.abs(x) + sizes[model][0] / 2))
      for (let at = -half; at <= half; at += 0.1) {
        const along = Math.max(reach - half, Math.min(half - reach, at))
        const toWays = Math.min(3, ...ways.map((way) => (way.side === side ? Math.min(Math.abs(way.from - along), Math.abs(way.to - along)) : way.side === (side + 2) % 4 ? 3 : 1.5)))
        const corner = half - Math.abs(along) - reach
        const score =
          { middle: -Math.abs(along) / half + long(side) * 0.12, corner: -corner * 2, window: windowAt(side, along) ? 2 - Math.abs(along) / half : -1, away: -corner * 0.3 }[wish] +
          toWays * (wish === 'away' ? 0.8 : 0.2)
        if (best && score <= best.score) continue
        const pieces = stand(group, side, along, off)
        if (fits(pieces)) best = { score, group: pieces }
      }
    }
    if (best) pieces.push(...best.group)
    return best !== undefined
  }
  /** Puts a group as close to the middle of the room as it fits. */
  const centre = (group: Group) => {
    const spots = []
    for (let x = -1.2; x <= 1.2; x += 0.2) for (let z = -1.2; z <= 1.2; z += 0.2) spots.push([x, z])
    spots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
    for (const [x, z] of spots) {
      for (const turn of wide > deep ? [1, 0] : [0, 1]) {
        const put = stand(group, turn, 0, 0).map((piece) => ({ ...piece, x: piece.x + (turn ? 0 : wide / 2) + x, z: piece.z + (turn ? deep / 2 : 0) + z }))
        if (!fits(put)) continue
        pieces.push(...put)
        return true
      }
    }
    return false
  }
  const first = (...tries: (() => boolean)[]) => tries.some((attempt) => attempt())

  if (kind === 'bedroom') {
    const beside = (x: number): Group => [['bedside', x, 0], ['tableLamp', x, 0.09, 0.52]]
    first(
      () => place([['bedDouble', 0, 0], ...beside(-1.12), ...beside(1.12), ['rug', 0, 1.1, 0, 0]], 'middle'),
      () => place([['bedDouble', 0, 0], ...beside(-1.12)], 'middle'),
      () => place([['bedSingle', 0, 0], ...beside(0.78)], 'corner'),
      () => place([['bedSingle', 0, 0]], 'corner'),
    )
    place([['wardrobe', 0, 0]], 'corner') || place([['bookcase', 0, 0]], 'corner')
    if (wide * deep > 11) place([['sideTable', 0, 0], ['plantSmall', -0.28, 0.08, 0.78], ['books', 0.2, 0.08, 0.78]], 'middle')
    if (wide * deep > 13) place([['armchair', 0, 0]], 'corner', 0.15)
    place([['plant', 0, 0]], 'corner', 0.08)
  } else if (kind === 'living') {
    const seats = (off: number): Group => [['sofa', 0, off], ['rug', 0, off + 0.6], ['coffeeTable', 0, off + 1.3]]
    const set = (depth: number): Group => [...seats(Math.max(0, depth - 4.4)), ['televisionCabinet', 0, depth - 0.46, 0, 2], ['television', 0, depth - 0.36, 0.45, 2]]
    first(
      ...(wide > deep ? [1, 0] : [0, 1]).flatMap((across) => {
        const depth = across ? deep : wide
        return depth < 2.9 ? [] : [() => placeAcross(set(depth), across)]
      }),
      () => place(seats(0), 'middle'),
      () => place([['sofa', 0, 0]], 'middle'),
    )
    place([['armchair', 0, 0]], 'corner', 0.2)
    place([['bookcase', 0, 0]], 'corner')
    place([['floorLamp', 0, 0]], 'corner', 0.1)
    place([['plant', 0, 0]], 'corner', 0.08)
  } else if (kind === 'dining') {
    const chairs = (...xs: number[]) => xs.flatMap((x): Group => [['chair', x, -0.12, 0, 0], ['chair', x, 1.3, 0, 2]])
    const roomy = wide * deep > 11
    first(
      () => roomy && centre([['rug', 0, -0.01], ['table', 0, 0.38], ...chairs(-0.45, 0.45), ['chair', -0.95, 0.615, 0, 1], ['chair', 0.95, 0.615, 0, 3]]),
      () => centre([['table', 0, 0.38], ...chairs(-0.45, 0.45)]),
      () => centre([['tableRound', 0, 0.26], ...chairs(0)]),
    )
    place([['televisionCabinet', 0, 0], ['plantSmall', -0.6, 0.1, 0.45], ['tableLamp', 0.6, 0.1, 0.45]], 'middle')
    place([['plant', 0, 0]], 'corner', 0.08)
    if (wide * deep > 16) place([['bookcase', 0, 0]], 'corner')
  } else if (kind === 'kitchen') {
    kitchen()
    if (!pieces.some(({ model }) => model === 'fridge')) place([['fridge', 0, 0]], 'corner')
    if (wide * deep > 11) centre([['tableRound', 0, 0.26], ['chair', 0, -0.12, 0, 0], ['chair', 0, 1.3, 0, 2]])
  } else if (kind === 'bathroom') {
    first(() => place([['bath', 0, 0]], 'corner'), () => place([['shower', 0, 0]], 'corner'))
    place([['sink', 0, 0], ['mirror', 0, 0, 1.15]], 'middle') || place([['sink', 0, 0]], 'middle')
    place([['toilet', 0, 0]], 'away')
    if (pieces.some(({ model }) => model === 'bath') && wide * deep > 7) place([['shower', 0, 0]], 'corner')
  } else if (kind === 'office') {
    const work: Group = [['desk', 0, 0], ['deskChair', 0.05, 0.5, 0, 2], ['laptop', 0, 0.2, 0.75], ['tableLamp', -0.55, 0.1, 0.75], ['books', 0.5, 0.1, 0.75]]
    first(() => place(work, 'window'), () => place(work, 'middle'))
    place([['bookcase', 0, 0], ['bookcase', 1.12, 0]], 'middle') || place([['bookcase', 0, 0]], 'corner')
    place([['armchair', 0, 0]], 'corner', 0.2)
    place([['floorLamp', 0, 0]], 'corner', 0.1)
    place([['plant', 0, 0]], 'corner', 0.08)
    centre([['rugRound', 0, 0]])
  } else if (kind === 'laundry') {
    first(() => place([['washer', -0.31, 0], ['dryer', 0.31, 0]], 'corner'), () => place([['washer', 0, 0]], 'corner'))
    place([['bookcase', 0, 0]], 'corner')
  } else if (kind === 'closet') {
    for (let n = 0; n < 4; n++) place([['bookcase', 0, 0]], 'corner')
  } else if (kind === 'hall') {
    place([['sideTable', 0, 0], ['tableLamp', -0.3, 0.05, 0.78], ['plantSmall', 0.25, 0.07, 0.78]], 'middle')
    if (wide * deep > 4) place([['coatRack', 0, 0]], 'corner', 0.06)
  } else {
    place([['bench', 0, 0]], 'window') || place([['bench', 0, 0]], 'middle')
    place([['plant', 0, 0]], 'corner', 0.08)
  }
  return pieces

  /** Puts a group that reaches from wall to wall, as near to the middle as it fits. */
  function placeAcross(group: Group, across: number) {
    for (let off = 0; off < long(across) / 2; off += 0.1) {
      for (const side of [across, across + 2]) {
        for (const along of [off, -off]) {
          const put = stand(group, side, along, 0.02)
          if (!fits(put)) continue
          pieces.push(...put)
          return true
        }
      }
    }
    return false
  }

  /** A row of cupboards along the longest free wall, and along a second one if the first is too short for everything. */
  function kitchen() {
    const rows = [0, 1, 2, 3].flatMap((side) => {
      const found: { side: number; from: number; to: number; light: number }[] = []
      const half = long(side) / 2
      for (let at = -half + 0.3; at <= half - 0.299; at += 0.05) {
        if (!fits(stand([['counter', 0, 0]], side, at, 0.02))) continue
        const last = found[found.length - 1]
        const light = windowAt(side, at) ? at : NaN
        if (last && at - last.to < 0.06) Object.assign(last, { to: at, light: Number.isNaN(last.light) ? light : last.light })
        else found.push({ side, from: at, to: at, light })
      }
      return found
    })
    rows.sort((a, b) => b.to - b.from - (a.to - a.from) || a.side - b.side)
    const needed: Model[] = ['counterSink', 'cooker', 'fridge']
    for (const { side, from, to, light } of rows.slice(0, 3)) {
      if (!needed.length) break
      const count = Math.floor((to - from) / 0.6 + 1.001)
      // The row starts in the corner it's closest to, so no gap is left there.
      const start = from + long(side) / 2 < long(side) / 2 - to ? from : to - (count - 1) * 0.6
      const row: Model[] = Array.from({ length: count }, (_, i) => (i % 2 ? 'counterDrawers' : 'counter'))
      const take = (model: Model, at: number) => {
        if (!needed.includes(model) || row[at] === undefined || !row[at].startsWith('counter') || row[at] === 'counterSink') return
        row[at] = model
        needed.splice(needed.indexOf(model), 1)
      }
      const sinkAt = Number.isNaN(light) ? Math.floor(count / 2) : Math.round((light - start) / 0.6)
      take('counterSink', Math.min(count - 1, Math.max(0, sinkAt)))
      const sink = row.indexOf('counterSink')
      if (count > 2) take('cooker', sink < 0 ? Math.floor(count / 2) : sink >= count / 2 ? Math.max(0, sink - 2) : Math.min(count - 1, sink + 2))
      if (count > 3 || sink < 0) take('fridge', row[count - 1].startsWith('counter') && row[count - 1] !== 'counterSink' ? count - 1 : 0)
      const group = row.flatMap((model, i): Group => {
        const x = start + i * 0.6
        const above: Group = model === 'fridge' ? [] : [[model === 'cooker' ? 'hood' : 'cupboard', x, 0, 1.46]]
        return [[model, x, 0], ...above]
      })
      for (const part of group) {
        const put = stand([[part[0], 0, 0, part[3]]], side, part[1], 0.02)
        const [piece] = put
        const others = pieces.splice(0) // pieces of one row stand close together
        const fine = fits(put) && !others.map(spaceOf).some(([a, b, c, d, e, f]) => overlaps(spaceOf(piece), [a, b, c, d, e, f]))
        pieces.push(...others)
        if (fine && passable([...pieces, piece])) pieces.push(piece)
      }
    }
  }
}

/** What people can put in a room, and what it's called. Lamps, books and the like come along with what they stand on. */
export const names: Partial<Record<Model, string>> = {
  armchair: 'Armchair', bath: 'Bath', bench: 'Bench', bookcase: 'Bookcase', chair: 'Chair', coatRack: 'Coat rack', coffeeTable: 'Coffee table', cooker: 'Cooker',
  desk: 'Desk', deskChair: 'Desk chair', table: 'Dining table', bedDouble: 'Double bed', dryer: 'Dryer', floorLamp: 'Floor lamp', fridge: 'Fridge',
  counter: 'Kitchen cupboard', counterDrawers: 'Kitchen drawers', counterSink: 'Kitchen sink', televisionCabinet: 'Low cabinet', bedside: 'Night table', plant: 'Plant',
  rugRound: 'Round rug', tableRound: 'Round table', rug: 'Rug', shower: 'Shower', sideTable: 'Side table', bedSingle: 'Single bed', sofa: 'Sofa', television: 'Television',
  toilet: 'Toilet', wardrobe: 'Wardrobe', sink: 'Washbasin', washer: 'Washing machine',
}

type Size = [wide: number, deep: number]
export const centimetres = (metres: number) => Math.round(metres * 100) / 100

/** A piece with everything on and above it, such as a lamp on a table or a cupboard over a sink. */
const stackOf = (pieces: Piece[], base: Piece) => {
  if (base.model.startsWith('rug')) return [base]
  const [left, , top, right, , bottom] = spaceOf(base)
  return pieces.filter(({ x, y, z }) => y > 0 && x > left && x < right && z > top && z < bottom).concat(base)
}

/** Puts a piece somewhere else in a room of a certain size, between its walls, with everything on it. */
export function movePiece(pieces: Piece[], base: Piece, [x, z]: [number, number], [wide, deep]: Size, quarters = 0): Piece[] {
  const turn = (base.turn + quarters) % 4
  const [left, , top] = spaceOf({ ...base, x: 0, z: 0, turn })
  const within = (at: number, most: number) => Math.max(-Math.max(0, most), Math.min(Math.max(0, most), at))
  const to = [within(x, wide / 2 + left), within(z, deep / 2 + top)]
  if (to[0] === base.x && to[1] === base.z && !quarters) return pieces
  const stack = stackOf(pieces, base)
  return pieces.map((one) => {
    if (!stack.includes(one)) return one
    let [dx, dz] = [one.x - base.x, one.z - base.z]
    for (let n = 0; n < quarters; n++) [dx, dz] = [dz, -dx]
    return { ...one, x: to[0] + dx, z: to[1] + dz, turn: (one.turn + quarters) % 4 }
  })
}

export const removePiece = (pieces: Piece[], base: Piece) => {
  const stack = stackOf(pieces, base)
  return pieces.filter((one) => !stack.includes(one))
}

/** Adds a piece as close to the middle of the room as there's space for it. */
export function addPiece(pieces: Piece[], model: Model, [wide, deep]: Size): Piece[] {
  const base: Piece = { model: model === 'television' ? 'televisionCabinet' : model, x: 0, y: 0, z: 0, turn: 0 }
  const taken = pieces.filter(({ model }) => !model.startsWith('rug')).map(spaceOf)
  const spots = []
  for (let x = -wide / 2; x <= wide / 2; x += 0.1) for (let z = -deep / 2; z <= deep / 2; z += 0.1) spots.push([centimetres(x), centimetres(z)])
  spots.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
  const free = spots
    .flatMap(([x, z]) => [0, 1].map((turn) => ({ ...base, x, z, turn })))
    .find((piece) => {
      const space = spaceOf(piece)
      const inside = space[0] >= -wide / 2 && space[2] >= -deep / 2 && space[3] <= wide / 2 && space[5] <= deep / 2
      return inside && (model.startsWith('rug') || !taken.some((other) => overlaps(space, other)))
    })
  const put = free ?? base
  const on: Piece[] = model === 'television' ? [{ ...put, model, y: sizes.televisionCabinet[1] }] : []
  return [...pieces, ...on, put]
}

const overlaps = (a: number[], b: number[]) => [0, 1, 2].every((i) => a[i] < b[i + 3] - 0.005 && a[i + 3] > b[i] + 0.005)

/** Furniture as far as light is concerned: boxes, of which tables and chairs only have a top. */
export const blockersOf = (house: House, furniture: Piece[][]) =>
  furniture.flatMap((pieces, room) => {
    const { box } = house.spaces[room]
    const [x, z] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
    return pieces.flatMap((piece, i): Blocker[] => {
      if (piece.model.startsWith('rug')) return []
      const [x0, y0, z0, x1, y1, z1] = spaceOf(piece)
      return [{ piece: room * 1000 + i, room, box: [x + x0, raised.has(piece.model) ? y1 - (y1 - y0) * 0.2 : y0, z + z0, x + x1, y1 - 0.01, z + z1] }]
    })
  })
