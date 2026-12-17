import { findOpenings } from './findOpenings.ts'
import { findLines, findRoom, preparePlan, type Box, type PreparedPlan } from './findRoom.ts'

/** A tap to find the room around, a room to find the doors and windows of, or one side of a room to find the lines for. */
export type Question = [x: number, y: number] | { box: Box; side?: number }

let plan: PreparedPlan

function answer(question: Question) {
  if (Array.isArray(question)) {
    const box = findRoom(plan, ...question)
    return { box, openings: box ? findOpenings(plan, box) : [] }
  }
  const { box, side } = question
  return side === undefined ? findOpenings(plan, box) : findLines(plan, box, side)
}

// The first message is the picture. Every later one is a question, answered on its own port.
self.onmessage = ({ data, ports }: MessageEvent<ImageData | Question>) => {
  if (data instanceof ImageData) {
    const gray = new Uint8Array(data.width * data.height)
    for (let i = 0; i < gray.length; i++) {
      gray[i] = data.data[i * 4] * 0.299 + data.data[i * 4 + 1] * 0.587 + data.data[i * 4 + 2] * 0.114
    }
    plan = preparePlan(gray, data.width, data.height)
  } else ports[0].postMessage(answer(data))
}
