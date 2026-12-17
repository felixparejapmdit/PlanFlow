import { CanvasTexture, EquirectangularReflectionMapping, RepeatWrapping, SRGBColorSpace } from 'three'

/** The same numbers every time, so a floor looks the same in the view, the stills and the video. */
function dice(seed: number) {
  let n = seed
  return () => {
    n = (n * 16807) % 2147483647
    return n / 2147483647
  }
}

function paint(width: number, height: number, draw: (on: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

/** A floor pattern in light greys, which the material colours in. It repeats every `size` metres. */
function pattern(size: number, draw: (on: CanvasRenderingContext2D, next: () => number) => void) {
  const texture = paint(1024, 1024, (on) => draw(on, dice(7)))
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(1 / size, 1 / size)
  texture.anisotropy = 8
  texture.userData.mimeType = 'image/jpeg' // in the 3D file, where a PNG would take ten times the space
  return texture
}

const grey = (light: number, alpha = 1) => `rgb(${light} ${light} ${light} / ${alpha})`

export const boards = () =>
  pattern(2, (on, next) => {
    const high = 1024 / 14
    for (let row = 0; row < 14; row++) {
      const shift = next() * 1024
      for (let x = 0, n = 0; n < 2; n++) {
        const long = n ? 1024 - x : 1024 * (0.4 + next() * 0.2)
        for (const start of [x + shift - 1024, x + shift]) {
          on.save()
          on.beginPath()
          on.rect(start, row * high, long, high)
          on.clip()
          const tone = 214 + ((row * 37 + n * 61) % 41)
          on.fillStyle = grey(tone)
          on.fillRect(start, row * high, long, high)
          const grain = dice(row * 31 + n * 17 + 5)
          for (let line = 0; line < 46; line++) {
            const y = (row + grain()) * high
            const bend = (grain() - 0.5) * 9
            on.strokeStyle = grey(grain() < 0.5 ? 110 : 255, 0.05 + grain() * 0.09)
            on.lineWidth = 0.6 + grain() * 2.2
            on.beginPath()
            on.moveTo(start, y)
            on.bezierCurveTo(start + long * 0.3, y + bend, start + long * 0.6, y - bend, start + long, y + bend / 2)
            on.stroke()
          }
          on.strokeStyle = grey(60, 0.5)
          on.lineWidth = 1.6
          on.strokeRect(start, row * high, long, high)
          on.restore()
        }
        x += long
      }
    }
  })

export const tiles = () =>
  pattern(1.2, (on, next) => {
    for (let i = 0; i < 4; i++) {
      const [x, y] = [(i % 2) * 512, Math.floor(i / 2) * 512]
      on.fillStyle = grey(236 + i * 4)
      on.fillRect(x, y, 512, 512)
      for (let spot = 0; spot < 26; spot++) {
        const [cx, cy, r] = [x + next() * 512, y + next() * 512, 30 + next() * 110]
        const blur = on.createRadialGradient(cx, cy, 0, cx, cy, r)
        blur.addColorStop(0, grey(next() < 0.5 ? 190 : 255, 0.16))
        blur.addColorStop(1, grey(220, 0))
        on.save()
        on.beginPath()
        on.rect(x, y, 512, 512)
        on.clip()
        on.fillStyle = blur
        on.fillRect(cx - r, cy - r, r * 2, r * 2)
        on.restore()
      }
    }
    on.strokeStyle = grey(150)
    on.lineWidth = 4
    for (const at of [0, 512, 1024]) on.stroke(new Path2D(`M${at} 0V1024M0 ${at}H1024`))
  })

/** What shows through the windows: a bright sky over soft, blurred greenery. */
export function outside() {
  const texture = paint(2048, 1024, (on) => {
    const next = dice(11)
    const air = on.createLinearGradient(0, 0, 0, 530)
    air.addColorStop(0, '#b4d3ee')
    air.addColorStop(0.7, '#e2eff8')
    air.addColorStop(1, '#f8fbfc')
    on.fillStyle = air
    on.fillRect(0, 0, 2048, 530)
    const lawn = on.createLinearGradient(0, 520, 0, 1024)
    lawn.addColorStop(0, '#dde6cf')
    lawn.addColorStop(0.2, '#cdd9ba')
    lawn.addColorStop(1, '#b5c59f')
    on.fillStyle = lawn
    on.fillRect(0, 520, 2048, 504)
    for (let i = 0; i < 700; i++) {
      const r = 10 + next() * 16
      const x = next() * 2048
      const y = 520 - next() * (16 + 14 * Math.sin(x * 0.012) + 12 * Math.sin(x * 0.031 + 2))
      const tone = ['#c3d0b8', '#b3c4a6', '#d3dcc9', '#a5b898'][Math.floor(next() * 4)]
      for (const at of [x - 2048, x, x + 2048]) {
        const blur = on.createRadialGradient(at, y, 0, at, y, r)
        blur.addColorStop(0, `${tone}d0`)
        blur.addColorStop(1, `${tone}00`)
        on.fillStyle = blur
        on.fillRect(at - r, y - r, r * 2, r * 2)
      }
    }
  })
  texture.mapping = EquirectangularReflectionMapping
  return texture
}
