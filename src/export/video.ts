import { BufferTarget, canEncodeVideo, CanvasSource, Mp4OutputFormat, Output, Quality, type VideoCodec } from 'mediabunny'
import { fps, framesOf } from '../path/route.ts'
import type { View } from '../scene/view.ts'
import { filmOn, type Film } from './film.ts'
import { label, loadFonts } from './sheet.ts'

const quality = new Quality('very-high')
const slow = 0.25 // seconds for one frame

/** Gives the page a moment to react. Unlike a timer, this doesn't slow down while the tab is in the background. */
const breathe = () =>
  new Promise<void>((done) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => done()
    port2.postMessage(0)
  })

/** Makes the MP4 frame by frame, on a canvas that can be watched meanwhile. Null when this browser can't write video. */
export async function makeVideo(canvas: HTMLCanvasElement, view: View, film: Film, onFrame: (done: number) => void, signal: AbortSignal) {
  await loadFonts()
  // Some phones say they can write full size, and then can't. Most players want H.264, so the others come last.
  const options: [VideoCodec, number][] = [['avc', 1], ['avc', 2 / 3], ['vp9', 1], ['av1', 1]]
  let failed: unknown
  for (const [codec, scale] of options) {
    const size = { width: film.shape.width * scale, height: film.shape.height * scale }
    if (!(await canEncodeVideo(codec, { ...size, quality }))) continue
    try {
      return await write(codec, scale)
    } catch (error) {
      signal.throwIfAborted()
      failed = error
    }
  }
  if (failed) throw failed
  return null

  async function write(codec: VideoCodec, scale: number) {
    const show = filmOn(canvas, view, film, scale)
    const source = new CanvasSource(canvas, { codec, quality, keyFrameInterval: 2 })
    const target = new BufferTarget()
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
    output.addVideoTrack(source, { frameRate: fps })
    output.setMetadataTags({ title: film.name, comment: label })
    await output.start()
    try {
      let [detail, began] = [1, 0]
      for (let frame = 0; frame < framesOf(film.walk); frame++) {
        signal.throwIfAborted()
        show(frame, detail)
        await source.add(frame / fps, 1 / fps)
        onFrame(frame + 1)
        await breathe()
        if (frame === 1) began = performance.now() // the first frames take longer, because everything is still being prepared
        if (frame === 6 && performance.now() - began > slow * 5000) detail = 0.5
      }
      await output.finalize()
    } catch (error) {
      await output.cancel()
      throw error
    }
    return new Blob([target.buffer!], { type: 'video/mp4' })
  }
}
