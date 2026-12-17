import { fps, opening, poseAt, type Walk } from '../path/route.ts'
import type { House } from '../scene/house.ts'
import type { Paper } from '../scene/stage.ts'
import type { View } from '../scene/view.ts'
import { makeSheet, type Shape } from './sheet.ts'

export interface Film {
  shape: Shape
  walk: Walk
  house: House
  paper: Paper
  name: string
}

/** Puts single frames of a film on a canvas. `detail` below 1 draws the house coarser, which takes less time. */
export function filmOn(canvas: HTMLCanvasElement, view: View, { shape, walk, house, paper, name }: Film, scale = 1) {
  const { photo, draw } = makeSheet(canvas, shape, scale, house, paper, name, walk.line)
  return (frame: number, detail = 1) => {
    const take = (bare?: boolean) => view.take(walk, frame, Math.round(photo[0] * detail), Math.round(photo[1] * detail), bare)
    const walked = frame - opening
    const there = Math.min(1, Math.max(0, frame / fps - 0.3) / 0.4) // at first there's only the plan
    if (there < 1) draw(take(true))
    if (there) draw(take(), there, walked < 0 ? undefined : poseAt(walk, walked), walk.frames.subarray(0, Math.max(0, walked) * 3))
  }
}
