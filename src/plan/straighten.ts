import { draw, keep } from './openPlan.ts'

/** A spot on a picture, as shares of its width and height. */
export type Corner = [across: number, down: number]

/** The corners of the whole picture: top left, top right, bottom right, bottom left. */
export const wholePicture: Corner[] = [[0, 0], [1, 0], [1, 1], [0, 1]]

/**
 * Where each spot of a flat page is on a picture of that page taken at an angle.
 * The corners are in the order of `wholePicture`. This is the usual four-point perspective map, solved by hand.
 */
export function fromFlat(corners: Corner[]) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners
  const [ax, ay, bx, by] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2]
  const [sx, sy] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3]
  const area = ax * by - bx * ay
  const g = (sx * by - bx * sy) / area
  const h = (ax * sy - sx * ay) / area
  return (u: number, v: number): Corner => {
    const depth = g * u + h * v + 1
    return [
      ((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / depth,
      ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / depth,
    ]
  }
}

/** Whether four corners still make a page: no side crosses another, and it isn't folded or almost flat. */
export function isPage(corners: Corner[]) {
  return corners.every(([x, y], i) => {
    const [[x1, y1], [x2, y2]] = [corners[(i + 1) % 4], corners[(i + 2) % 4]]
    return (x1 - x) * (y2 - y1) - (y1 - y) * (x2 - x1) > 0.005
  })
}

/**
 * Cuts the part between four corners out of a picture and pulls it flat. Corners given in a turned order turn the picture.
 * shortcut: the proportions come from the longest sides, so a photo at a steep angle stays a little squashed. Work out the
 * camera's angle from the corners if that shows up in real use.
 */
export async function straighten(picture: ArrayBuffer, corners: Corner[]) {
  const { canvas, context } = await draw(new Blob([picture]))
  const [across, down] = [canvas.width, canvas.height]
  const source = context.getImageData(0, 0, across, down).data
  const side = (a: number, b: number) =>
    Math.hypot((corners[a][0] - corners[b][0]) * across, (corners[a][1] - corners[b][1]) * down)
  const width = Math.max(1, Math.round(Math.max(side(0, 1), side(3, 2))))
  const height = Math.max(1, Math.round(Math.max(side(0, 3), side(1, 2))))

  const flat = new ImageData(width, height)
  const map = fromFlat(corners)
  for (let y = 0, at = 0; y < height; y++) {
    for (let x = 0; x < width; x++, at++) {
      const [u, v] = map((x + 0.5) / width, (y + 0.5) / height)
      const column = Math.min(across - 1.001, Math.max(0, u * across - 0.5))
      const row = Math.min(down - 1.001, Math.max(0, v * down - 0.5))
      const near = ((row | 0) * across + (column | 0)) * 4
      const [dx, dy] = [column % 1, row % 1]
      for (let channel = 0; channel < 4; channel++) {
        // A blend of the four nearest pixels keeps thin lines whole.
        const i = near + channel
        const upper = source[i] * (1 - dx) + source[i + 4] * dx
        const lower = source[i + across * 4] * (1 - dx) + source[i + across * 4 + 4] * dx
        flat.data[at * 4 + channel] = upper * (1 - dy) + lower * dy
      }
    }
  }
  canvas.width = width
  canvas.height = height
  context.putImageData(flat, 0, 0)
  return keep(canvas)
}
