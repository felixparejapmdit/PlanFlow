import { blockAt, ceiling, head, type House } from './house.ts'

// Daylight, worked out once when the house is built. Light comes in through the windows and bounces between floors,
// walls and ceilings. The sun's own patches are drawn sharply by the 3D view, only their bounced light is in here.

export type Colour = [red: number, green: number, blue: number]

/** Something that stands in the light: a piece of furniture, or a part of one. */
export interface Blocker {
  piece: number
  room: number
  /** Left, low, top, right, high, bottom. */
  box: number[]
}

/** Where to measure: places just off a surface, which way they face, and the room they're in. */
export interface Points {
  sample: ArrayLike<number>
  normal: ArrayLike<number>
  room: ArrayLike<number>
  /** The piece of furniture each place belongs to, which doesn't stand in its own light. */
  piece?: ArrayLike<number>
  /** The triangles between the places. Light is evened out along them. */
  index: ArrayLike<number>
}

export interface Light {
  /** Towards the sun. */
  sun: Colour
  /** The middle of each room that needs a lamp. */
  lamps: [x: number, z: number][]
  /** Light on each place, as red, green and blue. */
  daylight: Float32Array[]
}

export const sunlight: Colour = [15, 13.4, 11] // on a surface that faces the sun
const sky: Colour = [0.92, 0.98, 1.06]
const ground: Colour = [0.36, 0.36, 0.33]
const lampColour: Colour = [1.04, 1, 0.93]
const aim = 2.3 // average light in a room, where 3.14 makes a white wall fully white
const bounces = 6
const patchSize = 0.4
const seen = -1

/** Directions spread evenly over half a sphere, with more of them straight ahead, where light counts most. */
const spread = Array.from({ length: 72 }, (_, i) => {
  const out = Math.sqrt((i + 0.5) / 72)
  const turn = i * Math.PI * (3 - Math.sqrt(5))
  return [out * Math.cos(turn), out * Math.sin(turn), Math.sqrt(1 - out * out)]
})

/** `again` is for when only some rooms have changed: the other places keep the light they had. */
export function lightHouse(
  house: House,
  blockers: Blocker[],
  floors: Colour[],
  wall: Colour,
  groups: Points[],
  again?: { rooms: number[]; daylight: (Float32Array | undefined)[] },
): Light {
  const { spaces, holes, xs, ys, zs, area, solid } = house
  const [across, up, down] = [xs.length - 1, ys.length - 1, zs.length - 1]

  // Every floor, ceiling and wall is divided into patches that take in light and give part of it back.
  const patches = spaces.map(({ box }) => {
    const [wide, deep] = [box[2] - box[0], box[3] - box[1]]
    return { nx: Math.max(2, Math.round(wide / patchSize)), nz: Math.max(2, Math.round(deep / patchSize)), ny: 6, start: 0, wide, deep }
  })
  let count = 0
  for (const patch of patches) {
    patch.start = count
    count += 2 * patch.nx * patch.nz + 2 * (patch.nx + patch.nz) * patch.ny
  }
  const within = (part: number, parts: number) => Math.min(parts - 1, Math.max(0, Math.floor(part * parts)))
  /** Sides: 0 floor, 1 ceiling, then the walls at the left, top, right and bottom of the plan. */
  const patchAt = (room: number, side: number, x: number, y: number, z: number) => {
    const { nx, nz, ny, start, wide, deep } = patches[room]
    const { box } = spaces[room]
    const ix = within((x - box[0]) / wide, nx)
    const iz = within((z - box[1]) / deep, nz)
    if (side < 2) return start + side * nx * nz + iz * nx + ix
    const iy = within(y / ceiling, ny)
    const walls = start + 2 * nx * nz + (side > 3 ? (nx + nz) * ny : 0)
    return walls + (side % 2 === 0 ? iy * nz + iz : nz * ny + iy * nx + ix)
  }

  const inRoom = spaces.map(({ id }, room) => [
    ...blockers.filter((blocker) => blocker.room === room),
    ...holes.filter((hole) => hole.closed && hole.room === id).map(({ box: [x0, z0, x1, z1], side }): Blocker => {
      const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2]
      return { piece: -2, room, box: side % 2 ? [x0, 0, z - 0.02, x1, head, z + 0.02] : [x - 0.02, 0, z0, x + 0.02, head, z1] }
    }),
  ])
  const pieces = inRoom.map((all) => Int32Array.from(all, ({ piece }) => piece))
  const boxes = inRoom.map((all) => Float64Array.from(all.flatMap(({ box }) => box)))
  const walls = spaces.map(({ box }) => Float64Array.from(box))
  const behind = spaces.map(({ box }) => box.map((at, side) => blockAt(side % 2 ? zs : xs, at + (side < 2 ? -0.005 : 0.005))))
  const [blockX, blockY, blockZ] = [xs, ys, zs].map(byCentimetre)

  let [ox, oy, oz, home, own] = [0, 0, 0, 0, -1]
  let furnished = true
  const standAt = (x: number, y: number, z: number, room: number, piece = -1) => {
    ox = x
    oy = y
    oz = z
    home = room
    own = piece
  }
  /**
   * Looks along a line. Gives the patch it ends on, `seen` if it gets far enough or outdoors, or `-2 - room` for any other
   * thing. A room is empty up to its walls, so only doorways and the space around them are crossed block by block.
   */
  const look = (dx: number, dy: number, dz: number, far: number) => {
    const vx = 1 / dx
    const vy = 1 / dy
    const vz = 1 / dz
    let room = home
    let end = far
    let found = seen
    const meetFurniture = () => {
      const [box, piece] = [boxes[room], pieces[room]]
      for (let n = 0; n < piece.length; n++) {
        if (piece[n] === own || (!furnished && piece[n] >= 0)) continue
        const i = n * 6
        const near = Math.max((box[dx > 0 ? i : i + 3] - ox) * vx, (box[dy > 0 ? i + 1 : i + 4] - oy) * vy, (box[dz > 0 ? i + 2 : i + 5] - oz) * vz, 0)
        if (near >= end) continue
        if (near < (box[dx > 0 ? i + 3 : i] - ox) * vx && near < (box[dy > 0 ? i + 4 : i + 1] - oy) * vy && near < (box[dz > 0 ? i + 5 : i + 2] - oz) * vz) {
          end = near
          found = -2 - room
        }
      }
    }
    meetFurniture()
    let ix = blockX(ox)
    let iy = blockY(oy)
    let iz = blockZ(oz)
    let inside = area[iz * across + ix] === room
    let t = 0
    for (let step = 0; step < 300; step++) {
      if (inside) {
        const wall = walls[room]
        const tx = dx === 0 ? Infinity : (wall[dx > 0 ? 2 : 0] - ox) * vx
        const ty = dy === 0 ? Infinity : ((dy > 0 ? ceiling : 0) - oy) * vy
        const tz = dz === 0 ? Infinity : (wall[dz > 0 ? 3 : 1] - oz) * vz
        t = Math.min(tx, ty, tz)
        if (t >= end) return found
        const x = ox + dx * t
        const z = oz + dz * t
        if (t === ty) return patchAt(room, dy > 0 ? 1 : 0, x, 0, z)
        const y = oy + dy * t
        ix = t === tx ? behind[room][dx > 0 ? 2 : 0] : blockX(x)
        iy = blockY(y)
        iz = t === tx ? blockZ(z) : behind[room][dz > 0 ? 3 : 1]
        if (solid[(iz * up + iy) * across + ix]) return patchAt(room, t === tx ? (dx > 0 ? 4 : 2) : dz > 0 ? 5 : 3, x, y, z)
      } else {
        const tx = dx === 0 ? Infinity : (xs[dx > 0 ? ix + 1 : ix] - ox) * vx
        const ty = dy === 0 ? Infinity : (ys[dy > 0 ? iy + 1 : iy] - oy) * vy
        const tz = dz === 0 ? Infinity : (zs[dz > 0 ? iz + 1 : iz] - oz) * vz
        t = Math.min(tx, ty, tz)
        if (t >= end) return found
        if (t === tx) ix += dx > 0 ? 1 : -1
        else if (t === ty) iy += dy > 0 ? 1 : -1
        else iz += dz > 0 ? 1 : -1
        if (iy < 0 || iy >= up) return -2 - room
        if (ix < 0 || ix >= across || iz < 0 || iz >= down) return seen
        if (solid[(iz * up + iy) * across + ix]) return -2 - room
      }
      const place = area[iz * across + ix]
      if (place === -1) return seen
      inside = place >= 0
      if (inside && place !== room) {
        room = place
        meetFurniture()
      }
    }
    return -2 - room
  }

  const spots = new Float32Array(count * 7) // where each patch is, which way it faces, and its size
  const roomOf = new Int16Array(count)
  const shine = new Float32Array(count * 3) // the part of the light each patch gives back
  spaces.forEach(({ box }, room) => {
    const { nx, nz, ny, wide, deep } = patches[room]
    for (let side = 0; side < 6; side++) {
      const [us, vs] = side < 2 ? [nx, nz] : [side % 2 ? nx : nz, ny]
      for (let j = 0; j < vs; j++) {
        for (let i = 0; i < us; i++) {
          const [a, b] = [(i + 0.5) / us, (j + 0.5) / vs]
          const x = side < 2 || side % 2 ? box[0] + a * wide : side === 2 ? box[0] + 0.01 : box[2] - 0.01
          const z = side < 2 ? box[1] + b * deep : side % 2 === 0 ? box[1] + a * deep : side === 3 ? box[1] + 0.01 : box[3] - 0.01
          const y = side === 0 ? 0.01 : side === 1 ? ceiling - 0.01 : b * ceiling
          const facing = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]][side]
          const size = side < 2 ? (wide * deep) / (nx * nz) : ((side % 2 ? wide : deep) * ceiling) / (us * vs)
          const patch = patchAt(room, side, x, y, z)
          spots.set([x, y, z, ...facing, size], patch * 7)
          shine.set(side === 0 ? floors[room] : side === 1 ? [0.82, 0.82, 0.8] : wall, patch * 3)
          roomOf[patch] = room
        }
      }
    }
  })

  // The sun stands where it reaches the most floor, since a plan rarely says which way is north. Furniture doesn't count,
  // or the sun could jump when a chair is moved.
  furnished = false
  const suns = Array.from({ length: 16 }, (_, i): Colour => {
    const [high, around] = [0.62, ((i + 0.3) * Math.PI) / 8]
    return [Math.cos(high) * Math.cos(around), Math.sin(high), Math.cos(high) * Math.sin(around)]
  })
  const weight = { living: 3, dining: 2, bedroom: 1.5, kitchen: 1.5, office: 1.5 } as Record<string, number>
  const reach = suns.map((sun) => {
    let sum = 0
    for (let patch = 0; patch < count; patch++) {
      if (spots[patch * 7 + 4] !== 1) continue
      standAt(spots[patch * 7], 0.01, spots[patch * 7 + 2], roomOf[patch])
      if (look(...sun, Infinity) === seen) sum += spots[patch * 7 + 6] * (weight[spaces[roomOf[patch]].kind] ?? 1)
    }
    return sum
  })
  const sun = suns[reach.indexOf(Math.max(...reach))]
  furnished = true

  interface Source {
    at: number[]
    facing: number[]
    size: number
    /** The colour of its light. Windows have none, theirs depends on whether the sky or the ground shows. */
    colour?: Colour
  }
  const windows = spaces.map((_, room) =>
    holes
      .filter((hole) => hole.room === room && hole.next === undefined && !hole.closed)
      .flatMap(({ box, side, sill }): Source[] => {
        const flat = side % 2
        const [from, to] = flat ? [box[0], box[2]] : [box[1], box[3]]
        const [wide, high] = [Math.max(1, Math.round((to - from) / 0.4)), Math.max(3, Math.round((head - sill) / 0.4))]
        const inward = side < 2 ? 1 : -1
        const outer = box[side] - inward * 0.01
        return Array.from({ length: wide * high }, (_, i) => {
          const along = from + ((to - from) * ((i % wide) + 0.5)) / wide
          const y = sill + ((head - sill) * (Math.floor(i / wide) + 0.5)) / high
          return {
            at: flat ? [along, y, outer] : [outer, y, along],
            facing: flat ? [0, 0, inward] : [inward, 0, 0],
            size: (0.8 * (to - from) * (head - sill)) / (wide * high), // frames and glass take a fifth of the light
          }
        })
      }),
  )
  // Rooms without a wall between them are one space to the light. Rooms with an opening between them share some of it.
  const open = spaces.map(({ box }) => spaces.map((other) => box.every((at, side) => (side < 2 ? at <= other.box[side + 2] + 0.001 : at >= other.box[side - 2] - 0.001))))
  const whole = spaces.map((_, room) => room)
  open.forEach((row, a) => row.forEach((joined, b) => joined && whole.forEach((one, i) => one === whole[b] && (whole[i] = whole[a]))))
  const beside = spaces.map(({ id }, room) =>
    spaces.flatMap((other, i) => {
      const linked = holes.some((hole) => !hole.closed && ((hole.room === id && hole.next === other.id) || (hole.room === other.id && hole.next === id)))
      return linked || whole[i] === whole[room] ? [i] : []
    }),
  )

  /** Adds the light that reaches a place straight from the sources. Light below `least` isn't worth looking for. */
  const take = (into: Float32Array, i: number, nx: number, ny: number, nz: number, sources: Source[], gain: number, least = 0.004) => {
    for (const { at, facing, size, colour } of sources) {
      let [x, y, z] = [at[0] - ox, at[1] - oy, at[2] - oz]
      const far = Math.sqrt(x * x + y * y + z * z)
      if (far < 0.001) continue
      x /= far
      y /= far
      z /= far
      const here = nx * x + ny * y + nz * z
      const there = -(facing[0] * x + facing[1] * y + facing[2] * z)
      if (here <= 0 || there <= 0) continue
      const part = (gain * here * there * size) / (Math.PI * far * far + size)
      if (part * (colour ? colour[0] : 1) < least || look(x, y, z, far - 0.005) !== seen) continue
      const up = Math.min(1, Math.max(0, y * 5 + 0.5))
      for (let c = 0; c < 3; c++) into[i + c] += part * (colour ? colour[c] : sky[c] * up + ground[c] * (1 - up))
    }
  }

  /** The middle direction of a surface, with two others at right angles to it. */
  const turned = (nx: number, ny: number, nz: number) => {
    const [ax, ay, az] = Math.abs(ny) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    let [tx, ty, tz] = [ay * nz - az * ny, az * nx - ax * nz, ax * ny - ay * nx]
    const long = Math.hypot(tx, ty, tz)
    ;[tx, ty, tz] = [tx / long, ty / long, tz / long]
    const [bx, by, bz] = [ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx]
    return [tx, ty, tz, bx, by, bz]
  }
  const lookAround = (nx: number, ny: number, nz: number, report: (found: number) => void) => {
    const [tx, ty, tz, bx, by, bz] = turned(nx, ny, nz)
    for (const [a, b, c] of spread) report(look(a * tx + b * bx + c * nx, a * ty + b * by + c * ny, a * tz + b * bz + c * nz, Infinity))
  }

  // What each patch sees of the others never changes, so it's looked up once for all the bounces.
  const views = new Int32Array(count * spread.length)
  const direct = new Float32Array(count * 3)
  const sunny = new Float32Array(count)
  for (let patch = 0; patch < count; patch++) {
    const [x, y, z, nx, ny, nz] = spots.subarray(patch * 7, patch * 7 + 6)
    const room = roomOf[patch]
    standAt(x, y, z, room)
    let i = patch * spread.length
    lookAround(nx, ny, nz, (found) => (views[i++] = found))
    take(direct, patch * 3, nx, ny, nz, beside[room].flatMap((one) => windows[one]), 1, 0)
    const facing = nx * sun[0] + ny * sun[1] + nz * sun[2]
    if (facing <= 0) continue
    for (const [a, b] of [[-0.12, -0.1], [0.1, -0.12], [-0.1, 0.12], [0.12, 0.1]]) {
      standAt(x + (nx ? 0 : a), Math.max(0.01, y + (ny ? 0 : b)), z + (nz ? 0 : ny ? b : a), room)
      if (look(...sun, Infinity) === seen) sunny[patch] += facing / 4
    }
  }

  const average = (light: Float32Array) => {
    const sums = spaces.map(() => [0, 0, 0, 0])
    for (let patch = 0; patch < count; patch++) {
      const size = spots[patch * 7 + 6]
      const sum = sums[roomOf[patch]]
      for (let c = 0; c < 3; c++) sum[c] += light[patch * 3 + c] * size
      sum[3] += size
    }
    return sums.map(([r, g, b, size]) => [r / size, g / size, b / size, size])
  }
  /** Lets light bounce until what's left is too little to see. `first` arrives by itself, `extra` only bounces. */
  const bounce = (first: Float32Array, extra?: Float32Array) => {
    let light = first
    for (let n = 0; n < bounces; n++) {
      const given = light.map((value, i) => (value + (extra?.[i] ?? 0)) * shine[i])
      const means = average(light)
      const next = first.slice()
      for (let patch = 0; patch < count; patch++) {
        for (let i = patch * spread.length; i < (patch + 1) * spread.length; i++) {
          const found = views[i]
          if (found === seen) continue
          for (let c = 0; c < 3; c++) next[patch * 3 + c] += (found >= 0 ? given[found * 3 + c] : means[-2 - found][c] * 0.4) / spread.length
        }
      }
      light = next
    }
    return light
  }

  // Eyes get used to the light in a room, so a room with small windows is shown brighter than it measures.
  const fromSky = bounce(direct)
  const means = average(fromSky)
  const mean = (rooms: number[][]) => rooms.reduce((sum, one) => sum + one[1] * one[3], 0) / rooms.reduce((sum, one) => sum + one[3], 0)
  const usual = mean(means)
  const overall = (light: number[][], room: number) => mean(light.filter((_, i) => whole[i] === whole[room]))
  const gains = means.map((_, room) => (usual > 0 ? (aim / usual) * Math.min(5, (usual / Math.max(overall(means, room), 1e-6)) ** 0.85) : 0))
  const lamps = spaces.map(({ box }, room): Source[] => {
    const short = aim * 0.9 - means[room][1] * gains[room]
    if (short < aim * 0.4) return []
    const power = (short * means[room][3] * 0.35) / 0.12
    return [{ at: [(box[0] + box[2]) / 2, ceiling - 0.07, (box[1] + box[3]) / 2], facing: [0, -1, 0], size: 0.12, colour: lampColour.map((part) => part * power) as Colour }]
  })

  const lampLight = new Float32Array(count * 3)
  const fromSun = new Float32Array(count * 3)
  const sunPatches = spaces.map((): Source[] => [])
  for (let patch = 0; patch < count; patch++) {
    const [x, y, z, nx, ny, nz, size] = spots.subarray(patch * 7, patch * 7 + 7)
    const room = roomOf[patch]
    standAt(x, y, z, room)
    take(lampLight, patch * 3, nx, ny, nz, beside[room].flatMap((one) => lamps[one]), 1)
    if (!sunny[patch]) continue
    const colour = sunlight.map((part, c) => part * sunny[patch] * shine[patch * 3 + c]) as Colour
    sunPatches[room].push({ at: [x, y, z], facing: [nx, ny, nz], size, colour })
    for (let c = 0; c < 3; c++) fromSun[patch * 3 + c] = sunlight[c] * sunny[patch]
  }
  const fromRest = bounce(lampLight, fromSun)
  const given = fromRest.map((value, i) => (value + fromSky[i] * gains[roomOf[Math.floor(i / 3)]]) * shine[i])
  const total = average(fromRest).map((rest, room) => rest.map((value, c) => (c < 3 ? value + means[room][c] * gains[room] : value)))
  const around = total.map((light) => light.map((value) => value * 0.4))
  const levels = total.map((_, room) => (aim / overall(total, room)) ** 0.75)

  const daylight = groups.map(({ sample, normal, room, piece, index }, group) => {
    const old = again?.daylight[group]
    const keeps = (i: number) => old !== undefined && !again!.rooms.includes(room[i / 3])
    const light = new Float32Array(sample.length)
    const used = new Uint8Array(room.length)
    for (let i = 0; i < index.length; i++) used[index[i]] = 1
    const known = new Map<number, number>() // corners within the same 5 cm that face the same way share their light
    for (let i = 0; i < light.length; i += 3) {
      if (!used[i / 3] || keeps(i)) continue
      const here = room[i / 3]
      const [nx, ny, nz] = [normal[i], normal[i + 1], normal[i + 2]]
      let key = here + 1
      for (let c = 0; c < 3; c++) key = (key * 4096 + Math.round(sample[i + c] * 20) + 2048) * 5 + Math.round(normal[i + c] * 2) + 2
      const same = known.get(key)
      if (same !== undefined) {
        light.copyWithin(i, same, same + 3)
        continue
      }
      known.set(key, i)
      if (here < 0) {
        const up = 0.5 + ny / 2
        for (let c = 0; c < 3; c++) light[i + c] = aim * (sky[c] * up + ground[c] * (1 - up))
        continue
      }
      standAt(sample[i], sample[i + 1], sample[i + 2], here, piece?.[i / 3])
      for (const one of beside[here]) {
        take(light, i, nx, ny, nz, windows[one], gains[here])
        take(light, i, nx, ny, nz, lamps[one], 1)
        take(light, i, nx, ny, nz, sunPatches[one], 1)
      }
      lookAround(nx, ny, nz, (found) => {
        if (found === seen) return
        for (let c = 0; c < 3; c++) light[i + c] += (found >= 0 ? given[found * 3 + c] : around[-2 - found][c]) / spread.length
      })
      for (let c = 0; c < 3; c++) light[i + c] *= levels[here]
    }
    const soft = evened(light, index)
    for (let i = 0; i < soft.length; i += 3) if (keeps(i)) soft.set(old!.subarray(i, i + 3), i)
    return soft
  })
  return { sun, lamps: lamps.flat().map(({ at }) => [at[0], at[2]]), daylight }
}

/** Mixes the light at each corner with that of its neighbours, so shadows get no jagged edges. */
function evened(light: Float32Array, index: ArrayLike<number>) {
  const sum = new Float32Array(light.length)
  const count = new Uint8Array(light.length / 3)
  for (let i = 0; i < index.length; i++) {
    const [here, next] = [index[i], index[i % 3 === 2 ? i - 2 : i + 1]]
    for (const [a, b] of [[here, next], [next, here]]) {
      for (let c = 0; c < 3; c++) sum[a * 3 + c] += light[b * 3 + c]
      count[a]++
    }
  }
  return light.map((value, i) => (count[Math.floor(i / 3)] ? (value + sum[i] / count[Math.floor(i / 3)]) / 2 : value))
}

/** Finds blocks quickly, with a list that knows the block at every centimetre. */
function byCentimetre(lines: number[]) {
  const first = lines[0]
  const list = Uint16Array.from({ length: Math.ceil((lines[lines.length - 1] - first) * 100) }, (_, i) => blockAt(lines, first + (i + 0.5) / 100))
  return (at: number) => list[Math.min(list.length - 1, Math.max(0, Math.floor((at - first) * 100)))]
}
