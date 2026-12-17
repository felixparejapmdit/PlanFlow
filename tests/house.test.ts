import { expect, test } from 'vitest'
import { fps, planWalk, usualStops, type Stop } from '../src/path/route.ts'
import { addPiece, blockersOf, furnish, movePiece, removePiece, spaceOf } from '../src/scene/furniture.ts'
import { buildHouse, isIn, isSolid } from '../src/scene/house.ts'
import { lightHouse, type Colour } from '../src/scene/light.ts'
import { coverHouse } from '../src/scene/surfaces.ts'
import { labelledPlans, layoutOf } from './labelledPlans.ts'

const homes = Object.keys(labelledPlans).map((name) => {
  const layout = layoutOf(name)
  const house = buildHouse(layout)
  return { name, layout, house, furniture: furnish(house) }
})

test('rooms are hollow, walls are solid, and openings go through them', () => {
  for (const { layout, house } of homes) {
    for (const { box } of house.spaces) {
      const [x, z] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
      expect(isSolid(house, x, 1, z)).toBe(false)
      expect(isSolid(house, box[0] - house.thick / 2, 2.4, z)).toBe(!house.spaces.some((other) => isIn(other.box, box[0] - house.thick / 2, z)))
    }
    for (const { box } of house.holes) expect(isSolid(house, (box[0] + box[2]) / 2, 1.5, (box[1] + box[3]) / 2)).toBe(false)
    expect(house.holes.length).toBeGreaterThan(layout.openings.length * 0.9)
  }
})

test('furniture stands inside its room, and not inside other furniture', () => {
  for (const { name, house, furniture } of homes) {
    furniture.forEach((pieces, room) => {
      const [left, top, right, bottom] = house.spaces[room].box
      const spaces = pieces.filter(({ model }) => !model.startsWith('rug')).map((piece) => ({ ...piece, space: spaceOf(piece) }))
      for (const { model, space } of spaces) {
        expect(Math.max(-space[0], space[3]), `${name}: ${model}`).toBeLessThanOrEqual((right - left) / 2 + 0.01)
        expect(Math.max(-space[2], space[5]), `${name}: ${model}`).toBeLessThanOrEqual((bottom - top) / 2 + 0.01)
        const inside = spaces.filter(({ space: other }) => other !== space && [0, 1, 2].every((i) => space[i] < other[i + 3] - 0.01 && space[i + 3] > other[i] + 0.01))
        // Chairs are pushed in under their table.
        expect(inside.filter((one) => !/table|desk|chair/i.test(one.model)), `${name}: ${model}`).toEqual([])
      }
    })
  }
})

test('the walk reaches the rooms, through the doors and around the furniture', () => {
  for (const { name, house, furniture } of homes) {
    const stops = usualStops(house, furniture)
    const walk = planWalk(house, furniture, stops)
    expect(walk.stops.length, name).toBe(stops.length)
    expect(stops.length, name).toBeGreaterThanOrEqual(3)
    const pieces = furniture.flatMap((all, room) => {
      const { box } = house.spaces[room]
      const [x, z] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
      return all.filter(({ model, y }) => !model.startsWith('rug') && y < 1.4).map(spaceOf).map(([a, , b, c, , d]) => [x + a, z + b, x + c, z + d] as [number, number, number, number])
    })
    const { frames } = walk
    expect(frames.length / 3 / fps, name).toBeLessThanOrEqual(60)
    for (let i = 0; i < frames.length; i += 3) {
      const [x, z] = [frames[i], frames[i + 1]]
      expect(isSolid(house, x, 1, z) || pieces.some((box) => isIn(box, x, z)), `${name}, second ${i / 3 / fps}`).toBe(false)
      if (!i) continue
      expect(Math.hypot(x - frames[i - 3], z - frames[i - 2]) * fps, 'metres a second').toBeLessThan(2)
      expect(Math.abs(frames[i + 2] - frames[i - 1]) * fps, 'radians a second').toBeLessThan(2.4)
    }
  }
})

test('a stop on top of the furniture moves beside it, and a room without a way in is left out', () => {
  const { layout } = homes[0]
  // The library and the living room share one wide opening, which was measured from both sides.
  const closed = { ...layout, openings: layout.openings.filter(({ room, side, kind }) => kind === 'window' || !(room === 4 || (room === 5 && side === 1))) }
  const house = buildHouse(closed)
  const furniture = furnish(house)
  const box = house.spaces[0].box
  const bed = furniture[0].find(({ model }) => model.startsWith('bed'))!
  const onBed: Stop = { room: 1, at: [(box[0] + box[2]) / 2 + bed.x, (box[1] + box[3]) / 2 + bed.z] }
  const walk = planWalk(house, furniture, [{ room: 5 }, { room: 4 }, onBed])
  expect(walk.stops.map(({ index }) => index)).toEqual([0, 2])
  expect(isIn(box, walk.stops[1].x, walk.stops[1].z)).toBe(true)
  expect(Math.hypot(walk.stops[1].x - onBed.at![0], walk.stops[1].z - onBed.at![1])).toBeGreaterThan(0.3)
})

test('furniture stays between the walls, takes along what stands on it, and gets a free place when it is new', () => {
  const size: [number, number] = [4, 3]
  const table = { model: 'sideTable', x: 0, y: 0, z: 0, turn: 0 } as const
  const lamp = { model: 'tableLamp', x: 0.3, y: 0.78, z: 0.05, turn: 0 } as const
  const pieces = addPiece([lamp, table], 'sofa', size)
  expect(movePiece(pieces, table, [0, 0], size)).toBe(pieces) // nothing has changed, so nothing is saved or drawn again

  const [movedLamp, movedTable, sofa] = movePiece(pieces, table, [9, -9], size, 1)
  expect(movedTable).toMatchObject({ x: 1.825, z: -1, turn: 1 }) // it's a metre wide and 35 cm deep
  expect(movedLamp).toMatchObject({ x: 1.875, z: -1.3, turn: 1 })
  expect(sofa).toBe(pieces[2])
  const [a, b] = [spaceOf(table), spaceOf(sofa)]
  expect([0, 2].some((i) => a[i + 3] <= b[i] + 0.01 || b[i + 3] <= a[i] + 0.01)).toBe(true)
  expect(removePiece(pieces, table)).toEqual([sofa])
})

test('moving a chair changes the light in its own room only', { timeout: 20_000 }, () => {
  const { house, furniture } = homes[2]
  const groups = Object.values(coverHouse(house))
  const light = (pieces: typeof furniture, again?: Parameters<typeof lightHouse>[5]) =>
    lightHouse(house, blockersOf(house, pieces), house.spaces.map((): Colour => [0.45, 0.32, 0.2]), [0.8, 0.79, 0.76], groups, again)
  const { box } = house.spaces[0]
  const moved = furniture.with(0, movePiece(furniture[0], furniture[0].find(({ y }) => !y)!, [0.5, 0.5], [box[2] - box[0], box[3] - box[1]]))
  const [before, whole] = [light(furniture), light(moved)]
  const part = light(moved, { rooms: [0], daylight: before.daylight })
  expect(part.sun).toEqual(before.sun)
  let changed = 0
  groups.forEach(({ room }, group) => {
    const [old, anew, now] = [before, whole, part].map(({ daylight }) => daylight[group])
    for (let i = 0; i < now.length; i++) {
      expect(now[i]).toBe(room[Math.floor(i / 3)] === 0 ? anew[i] : old[i])
      if (now[i] !== old[i]) changed++
    }
  })
  expect(changed).toBeGreaterThan(100)
})

test('daylight reaches every surface', () => {
  const { house, furniture } = homes[3]
  const groups = Object.values(coverHouse(house))
  const light = lightHouse(house, blockersOf(house, furniture), house.spaces.map(() => [0.45, 0.32, 0.2]), [0.8, 0.79, 0.76], groups)
  groups.forEach(({ index, position }, i) => {
    expect(light.daylight[i].length).toBe(position.length)
    for (const corner of index) expect(light.daylight[i][corner * 3]).toBeGreaterThan(0.1)
    expect(Math.max(...light.daylight[i])).toBeLessThan(200) // a frame right beside the bright sky gets a lot
  })
})
