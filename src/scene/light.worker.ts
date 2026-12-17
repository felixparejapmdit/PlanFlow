import { lightHouse } from './light.ts'

onmessage = ({ data }: MessageEvent<Parameters<typeof lightHouse>>) => {
  const light = lightHouse(...data)
  postMessage(light, { transfer: light.daylight.map(({ buffer }) => buffer) })
}
