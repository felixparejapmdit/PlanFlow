import type { Box } from './findRoom.ts'

export interface Plan {
  name: string
  url: string
  width: number
  height: number
  findRoom: (x: number, y: number) => Promise<Box | null>
  close: () => void
}

const largest = 2000 // pixels on the longer side: sharp enough to read, small enough for a phone

/**
 * Opens a picture of a plan and starts reading it in the background.
 * The picture is redrawn first, which turns photos upright and leaves out hidden details such as where they were taken.
 */
export async function openPlan(name: string, source: Blob | string): Promise<Plan> {
  const file = typeof source === 'string' ? await (await fetch(source)).blob() : source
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

  const { width, height } = canvas
  const pixels = context.getImageData(0, 0, width, height)
  const redrawn = await new Promise<Blob>((done, failed) => {
    canvas.toBlob((blob) => (blob ? done(blob) : failed(new Error('The picture could not be redrawn'))), 'image/jpeg', 0.9)
  })

  const reader = new Worker(new URL('./reader.worker.ts', import.meta.url), { type: 'module' })
  reader.postMessage(pixels, [pixels.data.buffer])
  const url = URL.createObjectURL(redrawn)
  return {
    name,
    url,
    width,
    height,
    findRoom: (x, y) =>
      new Promise((done, failed) => {
        const { port1, port2 } = new MessageChannel()
        port1.onmessage = ({ data }) => done(data)
        reader.onerror = () => failed(new Error('The plan reader stopped'))
        reader.postMessage([x, y], [port2])
      }),
    close: () => {
      reader.terminate()
      URL.revokeObjectURL(url)
    },
  }
}
