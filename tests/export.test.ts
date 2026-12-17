import { expect, test } from 'vitest'
import { arrange, shapes, wrap } from '../src/export/sheet.ts'
import { fps, framesOf, planFilm, usualStops } from '../src/path/route.ts'
import { furnish } from '../src/scene/furniture.ts'
import { buildHouse } from '../src/scene/house.ts'
import { labelledPlans, layoutOf } from './labelledPlans.ts'

test('a film is as long as asked, and a short one keeps the first stops', { timeout: 20_000 }, () => {
  for (const name of Object.keys(labelledPlans)) {
    const house = buildHouse(layoutOf(name))
    const furniture = furnish(house)
    const stops = usualStops(house, furniture)
    const [whole, half, short] = [60, 30, 15].map((seconds) => {
      const walk = planFilm(house, furniture, stops, seconds)
      expect(framesOf(walk) / fps, name).toBeLessThanOrEqual(seconds)
      return walk.stops.map(({ room }) => room)
    })
    expect(whole, name).toEqual(stops.map(({ room }) => room))
    expect(half, name).toEqual(whole.slice(0, half.length))
    expect(short, name).toEqual(whole.slice(0, short.length))
    expect(short.length, name).toBeGreaterThanOrEqual(2)
  }
})

test('every plan fits on the sheet with its name, and leaves the label free', () => {
  for (const shape of shapes) {
    for (const ratio of [0.3, 0.8, 1, 1.74, 4]) {
      const { block, plan, words } = arrange(shape, ratio)
      const [left, top, right, bottom] = [block[0], block[1], block[0] + block[2], block[1] + block[3]]
      expect(plan[2] / plan[3]).toBeCloseTo(ratio)
      for (const [x, y, width, height] of [plan, words]) {
        expect(x).toBeGreaterThanOrEqual(left)
        expect(y).toBeGreaterThanOrEqual(top)
        expect(x + width).toBeLessThanOrEqual(right + 0.01)
        expect(y + height).toBeLessThanOrEqual(bottom + 0.01)
      }
      expect(words[0] >= plan[0] + plan[2] || words[1] >= plan[1] + plan[3], `${shape.id} ${ratio}`).toBe(true)
      expect(words[2], `${shape.id} ${ratio}`).toBeGreaterThanOrEqual(300)
      expect(words[3], `${shape.id} ${ratio}`).toBeGreaterThanOrEqual(100)
      expect(shape.photo[1] >= bottom || top > shape.photo[1] + 64, `${shape.id} ${ratio}`).toBe(true)
    }
  }
})

test('long names break into lines, and the rest becomes dots', () => {
  const measure = (text: string) => text.length
  expect(wrap('House with two porches', 12, 3, measure)).toEqual(['House with', 'two porches'])
  expect(wrap('House with two porches', 12, 1, measure)).toEqual(['House with…'])
  expect(wrap('IMG_20240312_123456', 12, 2, measure)).toEqual(['IMG_2024031…'])
})
