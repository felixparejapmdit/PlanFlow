import type { FoundOpening } from './findOpenings.ts'
import type { Box, Line } from './findRoom.ts'
import type { Question } from './reader.worker.ts'

export interface Plan {
  url: string
  width: number
  height: number
  findRoom: (x: number, y: number) => Promise<{ box: Box | null; openings: FoundOpening[] }>
  findOpenings: (box: Box) => Promise<FoundOpening[]>
  findLines: (box: Box, side: number) => Promise<Line[]>
  close: () => void
}

// Pixels on the longer side. Reading needs less than what is kept, because cropping a photo later uses up some of it.
const kept = 4000
const read = 2000

export async function draw(file: Blob, largest = kept) {
  const picture = await createImageBitmap(file)
  const scale = Math.min(1, largest / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.fillStyle = '#fff' // see-through pictures would otherwise turn black
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  return { canvas, context }
}

/**
 * Makes the copy of a user's picture that PlanFlow keeps.
 * Redrawing it turns photos upright and leaves out hidden details such as where they were taken.
 */
export const copyPicture = async (file: Blob) => keep((await draw(file)).canvas)

export async function keep(canvas: HTMLCanvasElement) {
  const copy = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9))
  if (!copy) throw new Error('The picture could not be redrawn')
  return copy.arrayBuffer()
}

/** Opens the picture of a plan and starts reading it in the background. */
export async function openPlan(picture: string | ArrayBuffer): Promise<Plan> {
  const file =
    typeof picture === 'string' ? await (await fetch(picture)).blob() : new Blob([picture], { type: 'image/jpeg' })
  const { canvas, context } = await draw(file, read)
  const { width, height } = canvas
  const pixels = context.getImageData(0, 0, width, height)

  const reader = new Worker(new URL('./reader.worker.ts', import.meta.url), { type: 'module' })
  reader.postMessage(pixels, [pixels.data.buffer])
  const ask = <Answer>(question: Question) =>
    new Promise<Answer>((done, failed) => {
      const { port1, port2 } = new MessageChannel()
      port1.onmessage = ({ data }) => done(data)
      reader.onerror = () => failed(new Error('The plan reader stopped'))
      reader.postMessage(question, [port2])
    })

  const url = URL.createObjectURL(file)
  return {
    url,
    width,
    height,
    findRoom: (x, y) => ask([x, y]),
    findOpenings: (box) => ask({ box }),
    findLines: (box, side) => ask({ box, side }),
    close: () => {
      reader.terminate()
      URL.revokeObjectURL(url)
    },
  }
}
