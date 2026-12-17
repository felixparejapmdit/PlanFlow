import { expect, test } from 'vitest'
import { fromFlat, isPage, wholePicture, type Corner } from '../src/plan/straighten.ts'

test('a page seen at an angle is pulled flat', () => {
  const corners: Corner[] = [[0.2, 0.1], [0.9, 0.2], [0.8, 0.9], [0.1, 0.7]]
  const map = fromFlat(corners)
  wholePicture.forEach(([u, v], i) => {
    expect(map(u, v)[0]).toBeCloseTo(corners[i][0])
    expect(map(u, v)[1]).toBeCloseTo(corners[i][1])
  })
  // The middle of a page lies where its two diagonals cross, however it's tilted.
  const [x, y] = map(0.5, 0.5)
  const along = ([[ax, ay], [bx, by]]: Corner[]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax)
  expect(along([corners[0], corners[2]])).toBeCloseTo(0)
  expect(along([corners[1], corners[3]])).toBeCloseTo(0)
})

test('corners that cross or fold are refused', () => {
  expect(isPage(wholePicture)).toBe(true)
  expect(isPage([[0, 0], [0, 1], [1, 1], [1, 0]])).toBe(false)
  expect(isPage([[0, 0], [1, 0], [0.4, 0.4], [0, 1]])).toBe(false)
})
