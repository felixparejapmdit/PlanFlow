import { findRoom, preparePlan, type PreparedPlan } from './findRoom.ts'

let plan: PreparedPlan

// The first message is the picture. Every later one is a tap, answered on its own port.
self.onmessage = ({ data, ports }: MessageEvent<ImageData | [x: number, y: number]>) => {
  if (data instanceof ImageData) {
    const gray = new Uint8Array(data.width * data.height)
    for (let i = 0; i < gray.length; i++) {
      gray[i] = data.data[i * 4] * 0.299 + data.data[i * 4 + 1] * 0.587 + data.data[i * 4 + 2] * 0.114
    }
    plan = preparePlan(gray, data.width, data.height)
  } else {
    ports[0].postMessage(findRoom(plan, ...data))
  }
}
