import { blockAt, ceiling, head, type House, type Kind } from './house.ts'

/** Triangles that share one material. `sample` is where the light at each corner is measured, just off the surface. */
export interface Surface {
  position: number[]
  normal: number[]
  uv: number[]
  index: number[]
  sample: number[]
  /** Which space each corner is in, or -1 outdoors. Decides which windows light it. */
  room: number[]
  /** The piece of furniture each corner belongs to, or -1 for the house. */
  piece: number[]
}

/** One surface for every material, by its name in the styles. */
export type Surfaces = Record<string, Surface>

/** A finished surface, in the form that the graphics card and the daylight worker take. */
export type Part = { name: string; index: Uint32Array } & Record<Exclude<keyof Surface, 'index'>, Float32Array>

export const pack = (surfaces: Surfaces): Part[] =>
  Object.entries(surfaces).map(([name, { index, position, normal, uv, sample, room, piece }]) => ({
    name,
    index: new Uint32Array(index),
    position: new Float32Array(position),
    normal: new Float32Array(normal),
    uv: new Float32Array(uv),
    sample: new Float32Array(sample),
    room: new Float32Array(room),
    piece: new Float32Array(piece),
  }))

/** Floors that get wet are tiled, the others are wood. */
export const floorOf = (kind: Kind): 'boards' | 'tiles' => (['bathroom', 'kitchen', 'laundry'].includes(kind) ? 'tiles' : 'boards')

/** Lines across a surface. They lie closer together near its ends, where corners get darker, and one lies on every cut. */
function ticks(from: number, to: number, cuts: number[] = [], widest = 0.3) {
  const exact = [from, ...cuts.filter((at) => at > from + 0.001 && at < to - 0.001), to].sort((a, b) => a - b)
  const close = [0.05, 0.15].flatMap((near) => [from + near, to - near])
  const free = close.filter((at) => at > from && at < to && exact.every((one) => Math.abs(one - at) > 0.03))
  return [...exact, ...free]
    .sort((a, b) => a - b)
    .flatMap((at, i, all) => {
      const gap = (all[i + 1] ?? at) - at
      const parts = Math.max(1, Math.ceil(gap / widest))
      return Array.from({ length: parts }, (_, part) => at + (gap * part) / parts)
    })
}

/** Adds a flat sheet that faces one way along an axis: 0 is x, 1 is y and 2 is z. `keep` can leave squares out. */
export function sheet(
  to: Surface,
  axis: number,
  at: number,
  facing: 1 | -1,
  us: number[],
  vs: number[],
  room: number,
  keep: (u: number, v: number) => boolean = () => true,
) {
  const [u, v] = axis === 1 ? [0, 2] : axis === 0 ? [2, 1] : [0, 1]
  const first = to.position.length / 3
  const within = (value: number, all: number[]) => {
    const inset = Math.min(0.03, (all[all.length - 1] - all[0]) / 3)
    return Math.min(all[all.length - 1] - inset, Math.max(all[0] + inset, value))
  }
  for (const b of vs) {
    for (const a of us) {
      const corner = [0, 0, 0]
      const normal = [0, 0, 0]
      const sample = [0, 0, 0]
      corner[axis] = at
      normal[axis] = facing
      sample[axis] = at + facing * 0.02
      corner[u] = a
      corner[v] = b
      sample[u] = within(a, us)
      sample[v] = within(b, vs)
      to.position.push(...corner)
      to.normal.push(...normal)
      to.sample.push(...sample)
      to.uv.push(a, b)
      to.room.push(room)
      to.piece.push(-1)
    }
  }
  const turned = (axis === 2) !== facing > 0
  for (let j = 0; j < vs.length - 1; j++) {
    for (let i = 0; i < us.length - 1; i++) {
      if (!keep((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2)) continue
      const a = first + j * us.length + i
      const [b, c, d] = [a + 1, a + us.length + 1, a + us.length]
      to.index.push(...(turned ? [a, c, b, a, d, c] : [a, b, c, a, c, d]))
    }
  }
}

/** Adds a box between two corners. */
export function block(to: Surface, [x0, y0, z0]: number[], [x1, y1, z1]: number[], room: number) {
  const [xs, ys, zs] = [[x0, x1], [y0, y1], [z0, z1]].map(([a, b]) => {
    const parts = Math.ceil((b - a) / 0.6)
    return Array.from({ length: parts + 1 }, (_, i) => a + ((b - a) * i) / parts)
  })
  sheet(to, 0, x0, -1, zs, ys, room)
  sheet(to, 0, x1, 1, zs, ys, room)
  sheet(to, 1, y0, -1, xs, zs, room)
  sheet(to, 1, y1, 1, xs, zs, room)
  sheet(to, 2, z0, -1, xs, ys, room)
  sheet(to, 2, z1, 1, xs, ys, room)
}

export const emptySurface = (): Surface => ({ position: [], normal: [], uv: [], index: [], sample: [], room: [], piece: [] })

/** Everything that belongs to the house itself: walls, floors, ceilings, frames, skirting and closed doors. */
export function coverHouse(house: House): Surfaces {
  const { spaces, holes, xs, ys, zs, solid, area } = house
  const [across, up, down] = [xs.length - 1, ys.length - 1, zs.length - 1]
  const surfaces: Surfaces = {}
  const get = (material: string) => (surfaces[material] ??= emptySurface())
  const solidAt = (ix: number, iy: number, iz: number) => solid[(iz * up + iy) * across + ix] > 0

  spaces.forEach(({ box, kind }, i) => {
    const [left, top, right, bottom] = box
    const mine = (x: number, z: number) => area[blockAt(zs, z) * across + blockAt(xs, x)] === i // where spaces overlap, the first one counts
    const [floorX, floorZ] = [ticks(left, right, xs), ticks(top, bottom, zs)]
    sheet(get(floorOf(kind)), 1, 0, 1, floorX, floorZ, i, mine)
    sheet(get('ceiling'), 1, ceiling, -1, floorX, floorZ, i, mine)

    for (const side of [0, 1, 2, 3]) {
      const flat = side % 2 === 1
      const at = box[side]
      const inward = side < 2 ? 1 : -1
      const beside = blockAt(flat ? zs : xs, at - inward * 0.005)
      const behind = (along: number, iy: number) =>
        flat ? solidAt(blockAt(xs, along), iy, beside) : solidAt(beside, iy, blockAt(zs, along))
      const [from, to] = flat ? [left, right] : [top, bottom]
      const changes = (flat ? xs : zs).filter((line) => ys.some((_, iy) => iy < up && behind(line - 0.002, iy) !== behind(line + 0.002, iy)))
      const along = ticks(from, to, changes)
      sheet(get('wall'), flat ? 2 : 0, at, inward, along, ticks(0, ceiling, ys), i, (a, y) => behind(a, blockAt(ys, y)))

      // Skirting runs along every piece of wall that reaches the floor.
      for (const [start, end] of runs(along, (a) => behind(a, 0))) {
        const face = [at, at + inward * 0.016].sort((a, b) => a - b)
        if (flat) block(get('trim'), [start, 0, face[0]], [end, 0.1, face[1]], i)
        else block(get('trim'), [face[0], 0, start], [face[1], 0.1, end], i)
      }
    }
  })

  // The other sides of the walls: outdoors, inside doorways, and the tops that show when the ceiling is off.
  const steps = (lines: number[], i: number) => ticks(lines[i], lines[i + 1], [], 0.6).filter((_, n, all) => n === 0 || n === all.length - 1 || all.length > 6)
  for (let iz = 0; iz < down; iz++) {
    for (let iy = 0; iy < up; iy++) {
      for (let ix = 0; ix < across; ix++) {
        if (!solidAt(ix, iy, iz)) continue
        const cell = iz * across + ix
        const [x, y, z] = [steps(xs, ix), steps(ys, iy), steps(zs, iz)]
        const side = (other: number, axis: number, at: number, facing: 1 | -1, us: number[], vs: number[]) => {
          if (area[other] >= 0) return // the room has its own sheet there
          const hole = holes.find(({ box }) => area[other] === -2 && inColumn(box, other))
          sheet(get(hole ? 'trim' : 'outer'), axis, at, facing, us, vs, hole ? spaces.findIndex(({ id }) => id === hole.room) : -1)
        }
        if (!solidAt(ix - 1, iy, iz)) side(cell - 1, 0, xs[ix], -1, z, y)
        if (!solidAt(ix + 1, iy, iz)) side(cell + 1, 0, xs[ix + 1], 1, z, y)
        if (!solidAt(ix, iy, iz - 1)) side(cell - across, 2, zs[iz], -1, x, y)
        if (!solidAt(ix, iy, iz + 1)) side(cell + across, 2, zs[iz + 1], 1, x, y)
        if (iy === up - 1) sheet(get('cap'), 1, ceiling, 1, x, z, -1)
        else if (!solidAt(ix, iy + 1, iz)) side(cell, 1, ys[iy + 1], 1, x, z)
        if (iy > 0 && !solidAt(ix, iy - 1, iz)) side(cell, 1, ys[iy], -1, x, z)
      }
    }
  }

  function inColumn(box: number[], cell: number) {
    const [x, z] = [(xs[cell % across] + xs[(cell % across) + 1]) / 2, (zs[Math.floor(cell / across)] + zs[Math.floor(cell / across) + 1]) / 2]
    return x > box[0] && x < box[2] && z > box[1] && z < box[3]
  }

  for (const { box, side, sill, kind, room, next, closed, out: outdoors } of holes) {
    const flat = side % 2 === 1
    const index = spaces.findIndex(({ id }) => id === room)
    const beyond = spaces.findIndex(({ id }) => id === next)
    const [from, to] = flat ? [box[0], box[2]] : [box[1], box[3]]
    const [front, back] = flat ? [box[1], box[3]] : [box[0], box[2]]
    /** A box given along the wall, upwards and through the wall. */
    const piece = (material: string, a: number[], b: number[], where = index) => {
      const turn = ([along, y, deep]: number[]) => (flat ? [along, y, deep] : [deep, y, along])
      const to = get(material)
      const first = to.room.length
      block(to, turn(a), turn(b), where)
      if (!outdoors) return
      for (let i = first; i < to.room.length; i++) if (to.normal[i * 3 + (flat ? 2 : 0)] * (side < 2 ? -1 : 1) > 0) to.room[i] = -1
    }
    if (sill === 0) sheet(get(floorOf(spaces[index].kind)), 1, 0, 1, [box[0], (box[0] + box[2]) / 2, box[2]], [box[1], (box[1] + box[3]) / 2, box[3]], index)

    const wide = 0.07
    for (const [face, out, where] of [[front, -1, side < 2 ? beyond : index], [back, 1, side < 2 ? index : beyond]]) {
      if (where < 0) continue // no casing on the outside of the house
      const deep = [face, face + out * 0.02].sort((a, b) => a - b)
      const low = sill && sill - 0.02
      piece('trim', [from - wide, low, deep[0]], [from, head + wide, deep[1]], where)
      piece('trim', [to, low, deep[0]], [to + wide, head + wide, deep[1]], where)
      piece('trim', [from, head, deep[0]], [to, head + wide, deep[1]], where)
      if (sill) {
        const board = [face - out * 0.01, face + out * 0.05].sort((a, b) => a - b)
        piece('trim', [from - wide - 0.02, sill - 0.03, board[0]], [to + wide + 0.02, sill, board[1]], where)
      }
    }

    const middle = (front + back) / 2
    if (kind === 'window') {
      const bar = (a: number[], b: number[]) => piece('trim', [a[0], a[1], middle - 0.025], [b[0], b[1], middle + 0.025])
      bar([from, sill], [from + 0.05, head])
      bar([to - 0.05, sill], [to, head])
      bar([from + 0.05, sill], [to - 0.05, sill + 0.05])
      bar([from + 0.05, head - 0.05], [to - 0.05, head])
      const panes = Math.max(1, Math.round((to - from) / 0.75))
      for (let i = 1; i < panes; i++) {
        const at = from + ((to - from) * i) / panes
        bar([at - 0.025, sill + 0.05], [at + 0.025, head - 0.05])
      }
      const rail = (sill + head) / 2 + 0.1
      piece('trim', [from + 0.05, rail, middle - 0.015], [to - 0.05, rail + 0.035, middle + 0.015])
    } else if (closed) {
      piece('trim', [from, 0.005, middle - 0.022], [to, head, middle + 0.022])
      const inset = (to - from) * 0.16
      for (const [low, high] of [[0.18, 0.92], [1.08, head - 0.18]]) {
        for (const out of [-1, 1]) {
          const deep = [middle + out * 0.022, middle + out * 0.03].sort((a, b) => a - b)
          piece('trim', [from + inset, low, deep[0]], [to - inset, high, deep[1]])
        }
      }
      for (const out of [-1, 1]) {
        const deep = [middle + out * 0.022, middle + out * 0.075].sort((a, b) => a - b)
        piece('metal', [to - 0.16, 1, deep[0]], [to - 0.06, 1.025, deep[1]])
      }
    }
  }
  return surfaces
}

/** The stretches between lines for which something holds. */
function runs(lines: number[], holds: (at: number) => boolean) {
  const found: [number, number][] = []
  for (let i = 0; i < lines.length - 1; i++) {
    if (!holds((lines[i] + lines[i + 1]) / 2)) continue
    if (found.length && found[found.length - 1][1] === lines[i]) found[found.length - 1][1] = lines[i + 1]
    else found.push([lines[i], lines[i + 1]])
  }
  return found
}
