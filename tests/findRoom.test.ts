import { readFileSync } from 'node:fs'
import jpeg from 'jpeg-js'
import { expect, test } from 'vitest'
import { findOpenings } from '../src/plan/findOpenings.ts'
import { findLines, findRoom, preparePlan, snap, type Box } from '../src/plan/findRoom.ts'
import { labelledOpenings, labelledPlans } from './labelledPlans.ts'

const plans = Object.entries(labelledPlans).map(([name, taps]) => {
  const { width, height, data } = jpeg.decode(readFileSync(`public/samples/${name}.jpg`), { useTArray: true })
  return { name, taps, plan: preparePlan(data.filter((_, i) => i % 4 === 0), width, height) }
})

test('one tap finds most rooms on the sample plans', () => {
  let rooms = 0
  let right = 0
  let edges = 0
  for (const { name, taps, plan } of plans) {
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

test('an edge dropped near its wall lands on it', () => {
  for (const screen of [1000, 360]) { // how wide the plan is shown on a computer and on a phone
    let drops = 0
    let right = 0
    for (const { taps, plan } of plans) {
      const pixel = plan.width / screen
      for (const [, , ...truth] of Object.values(taps)) {
        const box = truth.map((edge) => [edge].flat()[0]) as Box
        for (const side of [0, 1, 2, 3]) {
          const lines = findLines(plan, box, side)
          for (let off = -10; off <= 10; off += 2) {
            const at = snap(lines, box[side] + off * pixel, 12 * pixel)
            drops++
            if ([truth[side]].flat().some((edge) => Math.abs(edge - at) <= plan.size * 0.0075)) right++
          }
        }
      }
    }
    console.log(`${right} of ${drops} dropped edges land on their wall on a ${screen} pixel wide plan`)
    expect(right / drops).toBeGreaterThan(0.94)
  }
})

test('most doors and windows on the sample plans are found', () => {
  let openings = 0
  let right = 0
  let extra = 0
  for (const { name, taps, plan } of plans) {
    for (const [room, [, , ...truth]] of Object.entries(taps)) {
      const found = findOpenings(plan, truth.map((edge) => [edge].flat()[0]) as Box).map((one) => {
        const inside = labelledOpenings[name][room].filter(([side, from, to]) => one.side === side && one.to > from && one.from < to)
        return { ...one, inside, drawn: inside.reduce((sum, [, from, to]) => sum + to - from, 0) }
      })
      for (const label of labelledOpenings[name][room]) {
        const [side, from, to, kind] = label
        if (kind === 'either') continue
        openings++
        const match = found.some(
          (one) =>
            one.inside.includes(label) &&
            (one.kind === 'window') === (kind === 'window') &&
            Math.min(one.to, to) - Math.max(one.from, from) >= 0.8 * (to - from) &&
            one.to - one.from <= 1.35 * one.drawn, // a row of windows may be found as one
        )
        if (match) right++
        else console.log(`${name}, ${room}: no match for the ${kind} from ${from} to ${to} on side ${side}`)
      }
      extra += found.filter(({ inside }) => !inside.length).length
    }
  }
  console.log(`${right} of ${openings} doors and windows right, ${extra} found where there is none`)
  // These too are the scores on the day the test was written.
  expect(right).toBeGreaterThanOrEqual(119)
  expect(extra).toBeLessThanOrEqual(5)
})

test('a tap with no walls around it finds no room', () => {
  const blank = preparePlan(new Uint8Array(300 * 200).fill(255), 300, 200)
  for (const [x, y] of [[0, 0], [299, 199], [150, 100]]) expect(findRoom(blank, x, y)).toBeNull()
})
