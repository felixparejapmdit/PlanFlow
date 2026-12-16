// Finds the room around a tap on a floor plan, without AI. A box grows from the tap until each side meets a wall.
// The numbers were tuned on real 1921 plans and checked on 400 plans from a public data set: see docs/PLAN.md.

/** Left, top, right and bottom of a room's inner faces, in picture pixels. */
export type Box = [left: number, top: number, right: number, bottom: number]

/** Counts the marked pixels on one row or column between two positions. */
type Count = (line: number, from: number, to: number) => number

/** Running totals, so any stretch of a row or column can be counted in one step. */
function totals(lines: number, length: number, marked: (line: number, i: number) => boolean): Count {
  const sums = new Int32Array(lines * (length + 1))
  for (let line = 0; line < lines; line++) {
    let at = line * (length + 1)
    for (let i = 0; i < length; i++, at++) sums[at + 1] = sums[at] + (marked(line, i) ? 1 : 0)
  }
  return (line, from, to) => sums[line * (length + 1) + to] - sums[line * (length + 1) + from]
}

/** Calls back with the start and end of every unbroken marked stretch on every line. */
function eachRun(
  lines: number,
  length: number,
  marked: (line: number, i: number) => boolean,
  found: (line: number, from: number, to: number) => void,
) {
  for (let line = 0; line < lines; line++) {
    for (let i = 0; i < length; i++) {
      if (!marked(line, i)) continue
      const from = i
      while (i < length && marked(line, i)) i++
      found(line, from, i)
    }
  }
}

/** Marks pixels darker than their surroundings, so shadows on a photo don't count as ink. */
function findInk(gray: ArrayLike<number>, width: number, height: number) {
  const reach = Math.max(31, Math.floor(Math.max(width, height) / 12) | 1) >> 1
  const stride = width + 1
  const sums = new Uint32Array(stride * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x]
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row
    }
  }
  const ink = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - reach)
    const y1 = Math.min(height, y + reach + 1)
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - reach)
      const x1 = Math.min(width, x + reach + 1)
      const sum = sums[y1 * stride + x1] - sums[y0 * stride + x1] - sums[y1 * stride + x0] + sums[y0 * stride + x0]
      if (gray[y * width + x] * (x1 - x0) * (y1 - y0) < sum * 0.84) ink[y * width + x] = 1
    }
  }
  return ink
}

/** Rubs out every connected blob smaller than the limit: room names, sizes and small symbols. */
function dropLettering(ink: Uint8Array, width: number, height: number, limit: number) {
  const blob = new Int32Array(ink.length)
  for (let start = 0; start < ink.length; start++) {
    if (ink[start] !== 1) continue
    let size = 1
    let [left, top, right, bottom] = [width, height, 0, 0]
    blob[0] = start
    ink[start] = 2 // 2 means already visited
    for (let i = 0; i < size; i++) {
      const x = blob[i] % width
      const y = (blob[i] - x) / width
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const next = ny * width + nx
          if (ink[next] === 1) {
            ink[next] = 2
            blob[size++] = next
          }
        }
      }
    }
    if (Math.max(right - left, bottom - top) + 1 < limit) for (let i = 0; i < size; i++) ink[blob[i]] = 0
  }
}

/** Reads a grayscale picture once, so each tap afterwards is answered at once. */
export function preparePlan(gray: ArrayLike<number>, width: number, height: number) {
  const size = Math.max(width, height)
  const ink = findInk(gray, width, height)
  dropLettering(ink, width, height, size / 15)
  const inkInRow = (y: number, x: number) => ink[y * width + x] > 0
  const inkInColumn = (x: number, y: number) => ink[y * width + x] > 0

  // How long is the stroke through each pixel, sideways and downwards? The shorter one is the line's thickness.
  const across = new Uint16Array(ink.length)
  const down = new Uint16Array(ink.length)
  eachRun(height, width, inkInRow, (y, from, to) => across.fill(to - from, y * width + from, y * width + to))
  eachRun(width, height, inkInColumn, (x, from, to) => {
    for (let y = from; y < to; y++) down[y * width + x] = to - from
  })
  const thickness = new Int32Array(Math.max(4, Math.floor(size / 300) + 1))
  for (let i = 0; i < ink.length; i++) {
    const short = Math.min(across[i], down[i])
    if (Math.max(across[i], down[i]) > size / 28 && short < thickness.length) thickness[short]++
  }
  const thin = Math.max(1, thickness.indexOf(Math.max(...thickness))) // how thick this drawing's ordinary lines are

  const rows = totals(height, width, inkInRow)
  const columns = totals(width, height, inkInColumn)
  const isWall = (i: number) => Math.min(across[i], down[i]) >= 2.5 * thin
  const reach = Math.max(5, Math.floor(size / 170) | 1) >> 1 // lines this close count as one, which forgives a slight tilt

  /** Ink near each line, with the doorways between two ends of a thick wall filled in. */
  const closed = (lines: number, length: number, beside: Count, wallAt: (line: number, i: number) => boolean) => {
    const bridged = new Uint8Array(lines * length)
    const wallNear = (line: number, i: number) =>
      wallAt(line, i) || (line > 0 && wallAt(line - 1, i)) || (line < lines - 1 && wallAt(line + 1, i))
    let last = { line: -1, from: 0, to: 0 }
    eachRun(lines, length, wallNear, (line, from, to) => {
      const longest = Math.max(last.to - last.from, to - from)
      if (last.line === line && from - last.to <= size / 10 && longest >= size / 36) {
        bridged.fill(1, line * length + last.to, line * length + from)
      }
      last = { line, from, to }
    })
    return totals(lines, length, (line, i) => {
      return bridged[line * length + i] > 0 || beside(i, Math.max(0, line - reach), Math.min(lines, line + reach + 1)) > 0
    })
  }

  return {
    width,
    height,
    size,
    thin,
    reach,
    rows,
    columns,
    closedRows: closed(height, width, columns, (y, x) => isWall(y * width + x)),
    closedColumns: closed(width, height, rows, (x, y) => isWall(y * width + x)),
  }
}

export type PreparedPlan = ReturnType<typeof preparePlan>

/** The room around a tap, or null when there are no walls around it. Sides are numbered as in Box: odd ones lie flat. */
export function findRoom(plan: PreparedPlan, x: number, y: number): Box | null {
  const { width, height, size } = plan
  const start = Math.floor(size / 100)
  const box: Box = [
    Math.max(0, Math.round(x) - start),
    Math.max(0, Math.round(y) - start),
    Math.min(width - 1, Math.round(x) + start),
    Math.min(height - 1, Math.round(y) + start),
  ]

  /** How much of one side is drawn when that side sits at the given position. */
  const drawn = (side: number, at: number, [row, column]: [Count, Count]) => {
    const flat = side % 2 === 1
    const [lines, length] = flat ? [height, width] : [width, height]
    const extra = Math.floor(size / 38) // look a little past the corners
    const from = Math.max(0, box[flat ? 0 : 1] - extra)
    const to = Math.min(length, box[flat ? 2 : 3] + extra)
    const count = (flat ? row : column)(Math.min(Math.max(at, 0), lines - 1), from, to)
    return { count, share: count / Math.max(1, to - from) }
  }

  const growing = new Set([0, 1, 2, 3])
  let openSides = 0
  while (growing.size > 0) {
    for (const side of growing) {
      const next = box[side] + (side < 2 ? -1 : 1)
      const { count, share } = drawn(side, next, [plan.closedRows, plan.closedColumns])
      if (next <= 2 || next >= (side % 2 ? height : width) - 3) {
        openSides++ // ran off the picture without meeting a wall
        growing.delete(side)
      } else if (share >= 0.5 && count >= Math.floor(size / 34)) growing.delete(side)
      else box[side] = next
    }
  }

  // Each side stopped just short of a line. Move it onto the line, or past a thin border to a heavier wall close behind.
  for (let side = 0; side < 4; side++) {
    const outward = side < 2 ? -1 : 1
    const lines: { gap: number; thick: number }[] = []
    const look = Math.floor(size / 17)
    for (let gap = 0, since = -1; gap <= look; gap++) {
      const solid = gap < look && drawn(side, box[side] + outward * gap, [plan.rows, plan.columns]).share >= 0.5
      if (solid && since < 0) since = gap
      if (!solid && since >= 0) {
        lines.push({ gap: since, thick: gap - since })
        since = -1
      }
    }
    let wall = lines[0]
    if (wall && wall.thick <= 2.2 * plan.thin) {
      const heavy = 3 * Math.max(wall.thick, plan.thin)
      wall = lines.find((line) => line.thick >= heavy) ?? wall
    }
    box[side] += outward * (wall ? wall.gap : plan.reach)
  }
  const smallest = Math.min(box[2] - box[0], box[3] - box[1])
  return openSides > 1 || smallest < size / 34 ? null : box
}
