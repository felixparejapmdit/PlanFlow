import { expect, test } from 'vitest'
import { metresPerPixel, readLength, writeLength } from '../src/layout/size.ts'

test('lengths are read the way people write them', () => {
  for (const [text, metres] of [['3.45', 3.45], ['3,45 m', 3.45], ['4', 4]] as const) {
    expect(readLength(text, 'metres')).toBeCloseTo(metres)
  }
  for (const text of [`11' 6"`, '11 6', '11.5', '11ft 6in', '11,5']) expect(readLength(text, 'feet')).toBeCloseTo(3.505, 3)
  for (const text of ['', 'wide', '0', '-', '900']) expect(readLength(text, 'metres')).toBeUndefined()
})

test('a length written in feet never shows twelve inches', () => {
  expect(writeLength(3.6575, 'feet')).toBe(`12' 0"`)
  expect(writeLength(3.6575, 'metres')).toBe('3.66')
})

test('without a known size, a usual door is 80 cm wide', () => {
  const room = { id: 1, box: [0, 0, 400, 300] as [number, number, number, number], tap: [1, 1] as [number, number], approved: true }
  const door = { id: 1, room: 1, side: 0, from: 10, to: 60, kind: 'door' as const, approved: true }
  expect(metresPerPixel({ rooms: [room], openings: [door] })).toBeCloseTo(0.016)
  expect(metresPerPixel({ rooms: [room], openings: [] })).toBeCloseTo(0.01)
  expect(metresPerPixel({ rooms: [room], openings: [door], scale: 0.02 })).toBe(0.02)
})
