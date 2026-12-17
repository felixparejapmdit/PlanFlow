import { expect, test } from 'vitest'
import { readProject, writeProject } from '../src/export/projectFile.ts'
import type { Layout } from '../src/layout/project.ts'
import { layoutOf } from './labelledPlans.ts'

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 250]).buffer

test('a project file brings back the plan, its picture and everything made of it', async () => {
  const layout: Layout = {
    ...layoutOf('radford-bungalow'),
    scale: 0.02,
    look: 'modern',
    walk: [{ room: 1 }, { room: 2, at: [400, 200] }],
    furniture: { 1: [{ model: 'armchair', x: 0.5, y: 0, z: -1, turn: 1 }] },
  }
  const { name, picture, layout: read } = readProject(writeProject('Three-bedroom bungalow', jpeg, layout))
  expect(name).toBe('Three-bedroom bungalow')
  expect(new Uint8Array(await picture.arrayBuffer())).toEqual(new Uint8Array(jpeg))
  expect(read).toEqual(layout)
})

test('a damaged, newer or other file is refused with the reason', () => {
  const text = writeProject('Plan', jpeg, layoutOf('radford-bungalow'))
  const good = JSON.parse(text)
  const { rooms, openings } = good.layout
  const reason = (file: unknown) => {
    try {
      readProject(typeof file === 'string' ? file : JSON.stringify(file))
      return 'opened'
    } catch (error) {
      return (error as Error).message
    }
  }
  expect(reason(good)).toBe('opened')
  expect(reason('{"name": "a shopping list"}')).toMatch(/isn't a PlanFlow project/)
  expect(reason('not a file of ours')).toMatch(/isn't a PlanFlow project/)
  expect(reason(text.slice(0, 500))).toMatch(/part of it is missing/)
  expect(reason({ ...good, version: 2 })).toMatch(/newer PlanFlow/)
  expect(reason({ ...good, picture: 'data:image/jpeg;base64,***' })).toMatch(/picture can't be read/)
  expect(reason({ ...good, layout: { ...good.layout, rooms: [...rooms, rooms[0]] } })).toMatch(/two rooms have the same number/)
  expect(reason({ ...good, layout: { ...good.layout, rooms: [{ ...rooms[0], box: [5, 5, 1, 1] }], openings: [] } })).toMatch(/room 1 has wrong edges/)
  expect(reason({ ...good, layout: { ...good.layout, openings: [{ ...openings[0], room: 99 }] } })).toMatch(/opening 1 isn't in a room/)
  const toString = { 1: [{ model: 'toString', x: 0, y: 0, z: 0, turn: 0 }] }
  expect(reason({ ...good, layout: { ...good.layout, furniture: toString } })).toMatch(/furniture of room 1 is wrong/)
})
