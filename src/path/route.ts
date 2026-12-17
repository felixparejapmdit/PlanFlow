import { spaceOf, type Piece } from '../scene/furniture.ts'
import { blockAt, isIn, isSolid, type House } from '../scene/house.ts'

type Spot = [x: number, z: number]
/** Where someone stands, and which way they look: the angle from "down the plan" towards the right. */
export type Pose = [x: number, z: number, angle: number]

export const eyes = 1.55
export const fps = 30
export const longest = 60 // seconds
/** The frames of a film before the walk: the plan, the walls that rise out of it, and the way in. */
export const opening = 3.5 * fps
const haste = 1.5 // a shorter film leaves rooms out rather than go faster than this
const cell = 0.1
const pace = 1.25 // metres a second
const ramp = 0.6 // seconds to get up to that pace, and to stop
const pause = 2.2 // seconds in each room
const turning = 1.3 // radians a second, when standing still
const fastest = 1.7 // radians a second, at any time

/** A room on the walk, and where to stand in it, in metres. Without a spot the best view is looked up. */
export interface Stop {
  room: number
  at?: Spot
}

export interface Walk {
  /** The pose of the camera 30 times a second, one after the other. */
  frames: Float32Array
  /** The line over the floor. */
  line: Spot[]
  /** The stops it gets to. `index` is the place in the list that was asked for, which can have rooms without a way in. */
  stops: { index: number; room: number; x: number; z: number; frame: number }[]
  /** How many times faster than usual it goes, to be over in time. */
  speed: number
}

/** Where the camera is at one moment, which can lie between two frames. */
export const poseAt = ({ frames }: Walk, frame: number): Pose => {
  const last = frames.length / 3 - 1
  const i = Math.min(last, Math.floor(frame))
  const next = Math.min(last, i + 1)
  return [0, 1, 2].map((c) => frames[i * 3 + c] + (frames[next * 3 + c] - frames[i * 3 + c]) * (frame - i)) as Pose
}

/** The floor in squares of 10 cm, each with the distance to the nearest wall or piece of furniture. */
interface Floor {
  nx: number
  nz: number
  x0: number
  z0: number
  space: Float32Array
}

function floorOf(house: House, furniture: Piece[][]): Floor {
  const { xs, zs, area, holes, spaces } = house
  const [x0, z0] = [xs[0], zs[0]]
  const [nx, nz] = [Math.ceil((xs[xs.length - 1] - x0) / cell), Math.ceil((zs[zs.length - 1] - z0) / cell)]
  const space = new Float32Array(nx * nz)
  for (let i = 0; i < space.length; i++) {
    const [x, z] = [x0 + ((i % nx) + 0.5) * cell, z0 + (Math.floor(i / nx) + 0.5) * cell]
    const outdoors = area[blockAt(zs, z) * (xs.length - 1) + blockAt(xs, x)] === -1
    space[i] = outdoors || isSolid(house, x, 0.05, z) ? 0 : 100
  }
  const fill = (left: number, top: number, right: number, bottom: number) => {
    for (let iz = Math.max(0, Math.floor((top - z0) / cell)); iz < Math.min(nz, (bottom - z0) / cell); iz++) {
      for (let ix = Math.max(0, Math.floor((left - x0) / cell)); ix < Math.min(nx, (right - x0) / cell); ix++) space[iz * nx + ix] = 0
    }
  }
  for (const { box } of holes.filter(({ closed, out }) => closed || out)) fill(box[0], box[1], box[2], box[3])
  furniture.forEach((pieces, room) => {
    const { box } = spaces[room]
    const [midX, midZ] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
    for (const piece of pieces.filter(({ model, y }) => !model.startsWith('rug') && y < 1.4)) {
      const [left, , top, right, , bottom] = spaceOf(piece)
      fill(midX + left, midZ + top, midX + right, midZ + bottom)
    }
  })
  const near = [[-1, -1], [0, -1], [1, -1], [-1, 0]]
  for (const way of [1, -1]) {
    for (let n = 0; n < space.length; n++) {
      const i = way > 0 ? n : space.length - 1 - n
      for (const [dx, dz] of near) {
        const [ix, iz] = [(i % nx) + dx * way, Math.floor(i / nx) + dz * way]
        const other = ix < 0 || iz < 0 || ix >= nx || iz >= nz ? 0 : space[iz * nx + ix]
        space[i] = Math.min(space[i], other + cell * Math.hypot(dx, dz))
      }
    }
  }
  return { nx, nz, x0, z0, space }
}

const squareAt = ({ nx, nz, x0, z0 }: Floor, [x, z]: Spot) =>
  Math.min(nz - 1, Math.max(0, Math.floor((z - z0) / cell))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / cell)))
const middleOf = ({ nx, x0, z0 }: Floor, square: number): Spot => [x0 + ((square % nx) + 0.5) * cell, z0 + (Math.floor(square / nx) + 0.5) * cell]

const tight = 0.2 // metres from a wall or a piece of furniture, the least that someone needs

/** The place closest to a spot where someone can stand. */
function standNear(floor: Floor, [x, z]: Spot, allowed: (square: number, at: Spot) => boolean) {
  let best: { off: number; at: Spot } | undefined
  floor.space.forEach((space, square) => {
    if (space < tight) return
    const at = middleOf(floor, square)
    const off = Math.hypot(at[0] - x, at[1] - z)
    if ((!best || off < best.off) && allowed(square, at)) best = { off, at }
  })
  return best?.at
}

/** The shortest ways from one spot to everywhere else. They keep some distance from walls and furniture where they can. */
function waysFrom({ nx, nz, space }: Floor, start: number) {
  const far = new Float32Array(space.length).fill(Infinity)
  const before = new Int32Array(space.length).fill(-1)
  far[start] = 0
  const queue = [start]
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n]
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const [ix, iz] = [(i % nx) + dx, Math.floor(i / nx) + dz]
        if ((!dx && !dz) || ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue
        const next = iz * nx + ix
        if (space[next] < tight && space[next] <= space[i]) continue // someone who starts in a tight spot may still get out
        const length = far[i] + cell * Math.hypot(dx, dz) * (1 + 4 * Math.max(0, 0.6 - space[next]) ** 2)
        if (length >= far[next] - 1e-6) continue
        far[next] = length
        before[next] = i
        queue.push(next)
      }
    }
  }
  return { far, before }
}

/** The shortest way between two spots as a smooth line with a point every 5 cm, if there is one. */
function lead(floor: Floor, from: Spot, to: Spot, { far, before } = waysFrom(floor, squareAt(floor, from))) {
  const squares = [squareAt(floor, to)]
  if (far[squares[0]] === Infinity) return
  while (before[squares[0]] >= 0) squares.unshift(before[squares[0]])
  const points = [from, ...squares.slice(1, -1).map((square) => middleOf(floor, square)), to]
  for (let round = 0; round < 80; round++) {
    for (let i = 1; i < points.length - 1; i++) {
      const moved = [0, 1].map((c) => points[i][c] * 0.5 + (points[i - 1][c] + points[i + 1][c]) * 0.25) as Spot
      const [old, now] = [points[i], moved].map((at) => floor.space[squareAt(floor, at)])
      if (now >= Math.min(0.3, old)) points[i] = moved
    }
  }
  return spaced(points, 0.05)
}

function spaced(points: Spot[], step: number) {
  const line: Spot[] = [points[0]]
  let left = step
  for (let i = 1; i < points.length; i++) {
    let [ax, az] = points[i - 1]
    const [bx, bz] = points[i]
    let long = Math.hypot(bx - ax, bz - az)
    while (long >= left) {
      ax += ((bx - ax) * left) / long
      az += ((bz - az) * left) / long
      line.push([ax, az])
      long -= left
      left = step
    }
    left -= long
  }
  line.push(points[points.length - 1])
  return line
}

export const turnTo = (from: Spot, to: Spot) => Math.atan2(to[0] - from[0], to[1] - from[1])

/** What to look at in a room: the first piece of furniture and the middle of the room. */
function sight(house: House, furniture: Piece[][], room: number): Spot {
  const { box } = house.spaces[room]
  const main = furniture[room][0]
  return [(box[0] + box[2]) / 2 + (main?.x ?? 0) * 0.6, (box[1] + box[3]) / 2 + (main?.z ?? 0) * 0.6]
}

/** The spot in a room with the best view of it: far from what there is to see, with nothing tall in between. */
function viewpoint(house: House, furniture: Piece[][], floor: Floor, room: number): Spot | undefined {
  const { space } = floor
  const { box } = house.spaces[room]
  const [midX, midZ] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
  const target = sight(house, furniture, room)
  const tall = furniture[room].map(spaceOf).filter((piece) => piece[4] > 1.3 && piece[1] < 1.4)
  const [stepX, stepZ] = [box[2] - box[0], box[3] - box[1]].map((long) => Math.min(0.5, long / 4)) // a step into the room
  let best: { score: number; at: Spot } | undefined
  for (let i = 0; i < space.length; i++) {
    if (space[i] < tight) continue
    const at = middleOf(floor, i)
    if (Math.abs(at[0] - midX) > midX - box[0] - stepX || Math.abs(at[1] - midZ) > midZ - box[1] - stepZ) continue
    const far = Math.hypot(at[0] - target[0], at[1] - target[1])
    const hidden = [0.15, 0.3, 0.45, 0.6, 0.75].some((part) => {
      const [x, z] = [at[0] + (target[0] - at[0]) * part - midX, at[1] + (target[1] - at[1]) * part - midZ]
      return tall.some(([a, , c, d, , f]) => x > a - 0.2 && x < d + 0.2 && z > c - 0.2 && z < f + 0.2)
    })
    const score = Math.min(far, 4.2) + Math.min(space[i], 0.45) * 1.5 - (hidden ? 3 : 0)
    if (!best || score > best.score) best = { score, at }
  }
  return best?.at
}

/** The door a visitor comes in by: one that leads outdoors, if possible in an entrance or the living room. */
function entrance({ holes, spaces }: House) {
  const rank = (room: number) => {
    const { name, kind } = spaces.find(({ id }) => id === room)!
    return /entr|vestibule|foyer|front hall/i.test(name) ? -1 : (['living', 'hall', 'other', 'dining', 'kitchen'].indexOf(kind) + 9) % 9
  }
  const doors = holes.filter(({ out, kind }) => out && kind !== 'window').sort((a, b) => rank(a.room) - rank(b.room))
  const [door] = doors
  if (!door) return
  const { box, side, room } = door
  const inside = box[(side + 2) % 4] + (side < 2 ? 0.5 : -0.5)
  const at: Spot = side % 2 ? [(box[0] + box[2]) / 2, inside] : [inside, (box[1] + box[3]) / 2]
  return { at, room }
}

const passing = ['hall', 'closet', 'laundry']

/** The rooms worth a stop: the one a visitor comes in by, and then each time the nearest one that's left. */
export function usualStops(house: House, furniture: Piece[][]): Stop[] {
  const floor = floorOf(house, furniture)
  const worth = house.spaces.some(({ kind }) => !passing.includes(kind))
  const left = new Map(
    house.spaces.flatMap(({ id, kind }, room) => {
      const at = worth && passing.includes(kind) ? undefined : viewpoint(house, furniture, floor, room)
      return at ? [[id, at] as const] : []
    }),
  )
  const stops: Stop[] = []
  const door = entrance(house)
  let here = door?.at ?? left.values().next().value
  while (left.size && here) {
    const { far } = waysFrom(floor, squareAt(floor, here))
    const away = ([room, at]: [number, Spot]) => (!stops.length && room === door?.room ? 0 : far[squareAt(floor, at)])
    const [[room, at]] = [...left].sort((a, b) => away(a) - away(b))
    if (stops.length && far[squareAt(floor, at)] === Infinity) break
    stops.push({ room })
    left.delete(room)
    here = at
  }
  return stops
}

/** For walking around freely. */
export function explorer(house: House, furniture: Piece[][]) {
  const floor = floorOf(house, furniture)
  return {
    isFree: (at: Spot) => floor.space[squareAt(floor, at)] >= tight,
    /** The way to a spot, or to the closest place someone can get to. */
    way(from: Spot, to: Spot) {
      const ways = waysFrom(floor, squareAt(floor, from))
      const end = standNear(floor, to, (square) => ways.far[square] < Infinity)
      return end && lead(floor, from, end, ways)
    },
    /** Where a room looks best from. */
    view(room: number): Pose {
      const { box } = house.spaces[room]
      const at = viewpoint(house, furniture, floor, room) ?? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
      return [...at, turnTo(at, sight(house, furniture, room))]
    },
  }
}

/** Plans the whole walk: one line through the doorways, and the camera for every frame. */
export function planWalk(house: House, furniture: Piece[][], stops: Stop[], most = longest): Walk {
  const floor = floorOf(house, furniture)
  const door = entrance(house)
  const places = stops.flatMap(({ room: id, at }, index) => {
    const room = house.spaces.findIndex((space) => space.id === id)
    if (room < 0) return []
    const spot = at ? standNear(floor, at, (_, [x, z]) => isIn(house.spaces[room].box, x, z)) : viewpoint(house, furniture, floor, room)
    return spot ? [{ index, id, at: spot, look: turnTo(spot, sight(house, furniture, room)) }] : []
  })
  const line: Spot[] = []
  const path: Pose[] = []
  const reached: Walk['stops'] = []
  if (!places.length) return { frames: new Float32Array(), line, stops: reached, speed: 1 }

  let here = door?.at ?? places[0].at
  if (!lead(floor, here, places[0].at)) here = places[0].at
  let facing = turnTo(here, places[0].at)
  if (here === places[0].at) facing = places[0].look - 0.5
  for (const { index, id, at, look } of places) {
    const way = lead(floor, here, at)
    if (!way) continue
    line.push(...way)
    walkAlong(way, look)
    reached.push({ index, room: id, x: at[0], z: at[1], frame: path.length })
    lookAround(look)
    here = at
  }

  /** Walks a line, looking ahead, and turns to what there is to see towards the end. */
  function walkAlong(way: Spot[], look: number) {
    if (way.length < 3) return
    turn(way[0], turnTo(way[0], way[Math.min(way.length - 1, 24)]))
    let ahead = facing
    let goal: number | undefined // which way round to turn is decided once
    const long = (way.length - 1) * 0.05
    const top = Math.min(pace, long / ramp)
    const time = long / top + ramp
    const frames = Math.ceil(time * fps)
    for (let n = 1; n <= frames; n++) {
      const now = (n / frames) * time
      const metres = now < ramp ? (top * now * now) / ramp / 2 : now > time - ramp ? long - (top * (time - now) ** 2) / ramp / 2 : top * (now - ramp / 2)
      const gone = metres / 0.05
      const i = Math.min(way.length - 1, Math.floor(gone))
      const next = way[Math.min(way.length - 1, i + 1)]
      const spot = [0, 1].map((c) => way[i][c] + (next[c] - way[i][c]) * (gone - i)) as Spot
      const target = way[Math.min(way.length - 1, i + 26)]
      const toEnd = (way.length - 1 - gone) * 0.05
      if (Math.hypot(target[0] - spot[0], target[1] - spot[1]) > 0.3) ahead = nearest(turnTo(spot, target), ahead)
      const blend = Math.max(0, 1 - toEnd / 1.6)
      if (blend) goal ??= nearest(look, ahead)
      facing = ahead + ((goal ?? ahead) - ahead) * blend * blend * (3 - 2 * blend)
      path.push([...spot, facing])
    }
  }
  function lookAround(look: number) {
    const [x, z] = path.length ? path[path.length - 1] : here
    const from = facing
    const goal = nearest(look, from)
    for (let n = 1; n <= pause * fps; n++) {
      const part = n / (pause * fps)
      facing = goal + (from - goal) * (1 - part) ** 3 + 0.42 * Math.sin(part * Math.PI * 1.5) * Math.min(1, part * 2)
      path.push([x, z, facing])
    }
  }
  function turn([x, z]: Spot, to: number) {
    const goal = nearest(to, facing)
    const steps = Math.round((Math.abs(goal - facing) / turning) * fps)
    const from = facing
    for (let n = 1; n <= steps; n++) {
      const part = n / steps
      facing = from + (goal - from) * part * part * (3 - 2 * part)
      path.push([x, z, facing])
    }
    facing = goal
  }

  const seconds = path.length / fps
  const speed = Math.max(1, seconds / most)
  const count = Math.floor(path.length / speed)
  const calm = softened(path)
  const frames = new Float32Array(count * 3)
  for (let n = 0; n < count; n++) {
    const i = Math.floor(n * speed)
    const [now, next] = [calm[i], calm[Math.min(calm.length - 1, i + 1)]]
    frames.set(now.map((value, c) => value + (next[c] - value) * (n * speed - i)), n * 3)
  }
  for (const stop of reached) stop.frame = Math.min(count - 1, Math.round(stop.frame / speed))
  return { frames, line, stops: reached, speed }
}

export const framesOf = ({ frames }: Walk) => opening + frames.length / 3

/** The walk for a film. The longest one shows every stop, and a shorter one as many of the first stops as fit in. */
export function planFilm(house: House, furniture: Piece[][], stops: Stop[], seconds = longest): Walk {
  const most = seconds - opening / fps
  if (seconds === longest) return planWalk(house, furniture, stops, most)
  const { stops: reached } = planWalk(house, furniture, stops, Infinity)
  const many = reached.filter(({ frame }) => frame / fps + pause < most * haste).length
  return planWalk(house, furniture, stops.slice(0, (reached[Math.max(1, many) - 1]?.index ?? 0) + 1), most)
}

/** The same angle, written so it's less than half a turn away from another one. */
export const nearest = (angle: number, to: number) => angle - Math.round((angle - to) / (2 * Math.PI)) * 2 * Math.PI

/** Takes the jerks out of the camera: it never turns faster than a person would, and every move is averaged over about half a second. */
function softened(path: Pose[]) {
  const reach = 8
  const most = fastest / fps
  for (let i = 1; i < path.length; i++) path[i][2] = path[i - 1][2] + Math.min(most, Math.max(-most, path[i][2] - path[i - 1][2]))
  return path.map((_, i) => {
    const sum = [0, 0, 0]
    let total = 0
    for (let n = -reach; n <= reach; n++) {
      const one = path[Math.min(path.length - 1, Math.max(0, i + n))]
      const weight = reach + 1 - Math.abs(n)
      for (let c = 0; c < 3; c++) sum[c] += one[c] * weight
      total += weight
    }
    return sum.map((value) => value / total)
  })
}
