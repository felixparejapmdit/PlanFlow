import type { Pose, Walk } from '../path/route.ts'
import { toPicture, type House } from '../scene/house.ts'
import type { Paper } from '../scene/stage.ts'

type Area = [x: number, y: number, width: number, height: number]

export interface Shape {
  id: 'upright' | 'wide' | 'square'
  name: string
  use: string
  width: number
  height: number
  /** The part that shows the house. The plan gets the space above it, or lies on top of it like a card. */
  photo: Area
}

export const shapes: Shape[] = [
  { id: 'upright', name: 'Upright', use: 'For phones, stories and reels.', width: 1080, height: 1920, photo: [0, 780, 1080, 1140] },
  { id: 'wide', name: 'Wide', use: 'For computers, TVs and presentations.', width: 1920, height: 1080, photo: [0, 0, 1920, 1080] },
  { id: 'square', name: 'Square', use: 'For posts in a feed.', width: 1080, height: 1080, photo: [0, 400, 1080, 680] },
]

/** On every picture that leaves the app, so nobody takes it for a photo of a real home. */
export const label = 'Computer-generated 3D view'

// The sheet is paper, so it looks the same in the dark theme.
export const ink = { paper: '#ffffff', ground: '#edf0ef', text: '#1c2528', route: '#b5126f' }
const font = (weight: number, size: number) => `${weight} ${size}px Barlow, system-ui, sans-serif`
const edge = 40
const between = 28
const row = 50 // the height of a line of text

/** Canvas text only uses a font that's already there. */
export const loadFonts = () => Promise.all([500, 600].map((weight) => document.fonts.load(font(weight, 40))))

/** Where the plan and the words beside or under it go, for a plan of some width to height. */
export function arrange({ width, height, photo }: Shape, ratio: number) {
  const fit = (wide: number, high: number): [number, number] => [Math.min(wide, high * ratio), Math.min(wide / ratio, high)]
  if (!photo[1]) {
    const [wide, high] = fit(520, 420)
    const column = Math.max(wide, 380)
    const block: Area = [edge, height - edge - high - 3 * between - 2 * row, column + 2 * between, high + 3 * between + 2 * row]
    const [x, y] = [block[0] + between, block[1] + between]
    return { block, plan: [x, y, wide, high] as Area, words: [x, y + high + between, column, 2 * row] as Area }
  }
  const [inside, deep] = [width - 2 * edge, photo[1] - 2 * edge]
  const under = fit(inside, deep - between - 2 * row)
  const beside = fit(inside - between - 340, deep)
  const [wide, high] = under[0] > beside[0] ? under : beside
  return {
    block: [0, 0, width, photo[1]] as Area,
    plan: [edge, edge, wide, high] as Area,
    words: (under[0] > beside[0]
      ? [edge, edge + high + between, inside, 2 * row]
      : [edge + wide + between, edge, inside - wide - between, high]) as Area,
  }
}

/** Breaks words into lines of a certain width. What doesn't fit on the last line ends in dots. */
export function wrap(words: string, width: number, most: number, measure: (text: string) => number) {
  const lines: string[] = []
  for (const word of words.split(/\s+/)) {
    const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word
    if (lines.length && (measure(longer) <= width || lines.length === most)) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines.map((line) => {
    if (measure(line) <= width) return line
    while (line && measure(`${line}…`) > width) line = line.slice(0, -1)
    return `${line.trimEnd()}…`
  })
}

function start(canvas: HTMLCanvasElement, scale: number) {
  const context = canvas.getContext('2d', { alpha: false })!
  context.setTransform(scale, 0, 0, scale, 0, 0)
  context.imageSmoothingQuality = 'high'
  Object.assign(context, { lineJoin: 'round', lineCap: 'round' })
  return context
}
function stroke(context: CanvasRenderingContext2D, colour: string, width: number) {
  Object.assign(context, { strokeStyle: colour, lineWidth: width })
  context.stroke()
}

/** Where a place in the house is on a plan that takes up some area. */
const spotOn = ([left, top, width, height]: Area, house: House, paper: Paper) => (at: [x: number, z: number]) => {
  const [x, y] = toPicture(house, at)
  return [left + (x / paper.width) * width, top + (y / paper.height) * height] as const
}

/** Draws the plan with its route and the name under or beside it. Returns how many lines the name takes. */
function drawPlan(context: CanvasRenderingContext2D, { block, plan, words }: ReturnType<typeof arrange>, house: House, paper: Paper, name: string, line: Walk['line']) {
  context.fillStyle = ink.paper
  context.fillRect(...block)
  context.drawImage(paper.image, ...plan)
  context.beginPath()
  for (const at of line) context.lineTo(...spotOn(plan, house, paper)(at))
  stroke(context, `${ink.paper}dd`, 11)
  stroke(context, `${ink.route}80`, 3)
  context.font = font(600, 44)
  context.fillStyle = ink.text
  const lines = wrap(name, words[2], Math.max(1, Math.floor(words[3] / row) - 1), (text) => context.measureText(text).width)
  lines.forEach((text, i) => context.fillText(text, words[0], words[1] + i * row + 38))
  return lines.length
}

/** A card with the plan, the name and the label, for the 3D file. There it's fixed to the camera, in a corner of the whole picture. */
export function makeCard(shape: Shape, house: House, paper: Paper, name: string, line: Walk['line']) {
  const places = arrange({ ...shape, photo: [0, 0, shape.width, shape.height] }, paper.width / paper.height)
  const { block, plan, words } = places
  const card = document.createElement('canvas')
  const scale = 4
  Object.assign(card, { width: block[2] * scale, height: block[3] * scale })
  const context = start(card, scale)
  context.translate(-block[0], -block[1])
  drawPlan(context, places, house, paper, name, line)
  context.font = font(500, 36)
  context.fillText(label, words[0], words[1] + row + 38, words[2])
  return { card, block, plan, spot: spotOn(plan, house, paper) }
}

/**
 * A sheet like an architect's drawing: the house in 3D with its label, next to the plan it was made from.
 * Returns the size to draw the house at, and a function that puts everything on the canvas.
 */
export function makeSheet(canvas: HTMLCanvasElement, shape: Shape, scale: number, house: House, paper: Paper, name: string, line: Walk['line'] = []) {
  Object.assign(canvas, { width: shape.width * scale, height: shape.height * scale })
  const { photo } = shape
  const places = arrange(shape, paper.width / paper.height)
  const { block, plan, words } = places
  const spot = spotOn(plan, house, paper)

  // The plan, its route and the name stay the same from frame to frame.
  const back = document.createElement('canvas')
  Object.assign(back, { width: canvas.width, height: canvas.height })
  const lines = drawPlan(start(back, scale), places, house, paper, name, line)

  const context = start(canvas, scale)
  /** `cover` below 1 lets what was drawn before shine through. */
  const draw = (picture: CanvasImageSource, cover = 1, pose?: Pose, walked?: Float32Array) => {
    context.fillStyle = ink.ground
    if (cover === 1) context.fillRect(...photo)
    context.globalAlpha = cover
    context.drawImage(picture, ...photo)
    context.globalAlpha = 1
    const [x, y, wide, high] = block
    context.drawImage(back, x * scale, y * scale, wide * scale, high * scale, x, y, wide, high)
    if (pose) {
      const at = spot([pose[0], pose[1]])
      if (walked) {
        context.beginPath()
        for (let i = 0; i < walked.length; i += 9) context.lineTo(...spot([walked[i], walked[i + 1]]))
        context.lineTo(...at)
        stroke(context, ink.route, 6)
      }
      context.beginPath()
      context.moveTo(...at)
      context.arc(...at, 52, Math.PI / 2 - pose[2] - 0.5, Math.PI / 2 - pose[2] + 0.5)
      context.fillStyle = `${ink.route}59`
      context.fill()
      context.beginPath()
      context.arc(...at, 12, 0, 7)
      context.fillStyle = ink.route
      context.fill()
      stroke(context, ink.paper, 4)
      context.font = font(500, 40)
      const [room] = wrap(roomAt(house, pose).name, words[2], 1, (text) => context.measureText(text).width)
      context.fillText(room, words[0], words[1] + lines * row + 38)
    }
    context.font = font(500, 36)
    const long = context.measureText(label).width
    context.fillStyle = ink.paper
    context.fillRect(photo[0], photo[1], long + 2 * edge, 64)
    context.fillStyle = ink.text
    context.fillText(label, photo[0] + edge, photo[1] + 44)
  }
  return { photo: [Math.round(photo[2] * scale), Math.round(photo[3] * scale)] as [number, number], draw }
}

/** The room someone is in, or the closest one while they're in a doorway. */
function roomAt({ spaces }: House, [x, z]: Pose) {
  const far = ({ box: [left, top, right, bottom] }: House['spaces'][number]) => Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - z, 0, z - bottom))
  return spaces.reduce((best, one) => (far(one) < far(best) ? one : best))
}
