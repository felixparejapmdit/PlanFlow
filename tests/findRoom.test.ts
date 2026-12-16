import { readFileSync } from 'node:fs'
import jpeg from 'jpeg-js'
import { expect, test } from 'vitest'
import { findRoom, preparePlan } from '../src/plan/findRoom.ts'
import { labelledPlans } from './labelledPlans.ts'

test('one tap finds most rooms on the sample plans', () => {
  let rooms = 0
  let right = 0
  let edges = 0
  for (const [name, taps] of Object.entries(labelledPlans)) {
    const { width, height, data } = jpeg.decode(readFileSync(`public/samples/${name}.jpg`), { useTArray: true })
    const plan = preparePlan(data.filter((_, i) => i % 4 === 0), width, height)
    const closeEnough = plan.size * 0.02
    for (const [room, [x, y, ...truth]] of Object.entries(taps)) {
      const box = findRoom(plan, x, y)
      const good = truth.filter((edge, side) => box && [edge].flat().some((at) => Math.abs(at - box[side]) <= closeEnough)).length
      rooms++
      edges += good
      if (good === 4) right++
      else console.log(`${name}, ${room}: ${good} of 4 edges right, found ${box}, expected ${truth.join(' ')}`)
    }
  }
  console.log(`${right} of ${rooms} rooms fully right, ${edges} of ${rooms * 4} edges right`)
  // These are the scores on the day the test was written. Raise them when the finder improves.
  expect(right).toBeGreaterThanOrEqual(24)
  expect(edges).toBeGreaterThanOrEqual(108)
})

test('a tap with no walls around it finds no room', () => {
  const blank = preparePlan(new Uint8Array(300 * 200).fill(255), 300, 200)
  for (const [x, y] of [[0, 0], [299, 199], [150, 100]]) expect(findRoom(blank, x, y)).toBeNull()
})
