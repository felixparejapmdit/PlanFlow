import type { Colour } from './light.ts'

/** A style: one colour for every material of the house and its furniture. */
export interface Look {
  id: string
  name: string
  colours: Record<string, string>
  /** Without the patterns of boards and tiles. */
  plain?: boolean
}

const everywhere = { cap: '#4a5357', plant: '#5f8150', screen: '#15181a', mirror: '#cfd6d8', glass: '#cfdcdc', lamp: '#fff1d6', ceramic: '#f6f5f2' }

export const looks: Look[] = [
  {
    id: 'natural',
    name: 'Natural',
    colours: {
      ...everywhere,
      wall: '#efebe3', outer: '#efebe3', ceiling: '#f6f4f0', trim: '#f6f4ef', boards: '#cfa578', tiles: '#d9d5cc',
      metal: '#a7a49d', metalLight: '#efeeea', metalMedium: '#c2c0ba', metalDark: '#3b3c3c',
      wood: '#c9a274', woodDark: '#8f6c4b', cabinet: '#e9e4d8', cabinetDark: '#cfc8b8', counter: '#b98f63',
      fabric: '#d6cfbf', accent: '#8a9a7e', blanket: '#a9b39c', linen: '#f3efe6', rug: '#ddd3bf', rugDark: '#b7a98d',
      bookA: '#a65f46', bookB: '#e6dcc6', bookC: '#6f8370', bookD: '#c29a5b',
    },
  },
  {
    id: 'modern',
    name: 'Modern',
    colours: {
      ...everywhere,
      wall: '#e6e6e4', outer: '#e6e6e4', ceiling: '#f3f3f2', trim: '#f2f2f0', boards: '#8f6a4e', tiles: '#a3a4a4',
      metal: '#3a3d40', metalLight: '#dcdddd', metalMedium: '#8f9294', metalDark: '#1f2122',
      wood: '#6b4a35', woodDark: '#3a2c23', cabinet: '#434a4f', cabinetDark: '#2f3438', counter: '#d9d9d6',
      fabric: '#8b9095', accent: '#b98336', blanket: '#56687a', linen: '#e9e9e7', rug: '#c9cbcc', rugDark: '#8d9297',
      bookA: '#b98336', bookB: '#dcdcd9', bookC: '#3f5c73', bookD: '#2f3438',
    },
  },
  {
    id: 'classic',
    name: 'Classic',
    colours: {
      ...everywhere,
      wall: '#ece0c6', outer: '#ece0c6', ceiling: '#f5f0e4', trim: '#f4efe3', boards: '#7c4a2c', tiles: '#e2dccb',
      metal: '#a98445', metalLight: '#efeae0', metalMedium: '#c3b48d', metalDark: '#3a322a',
      wood: '#6f4127', woodDark: '#472818', cabinet: '#4c685b', cabinetDark: '#374d43', counter: '#efe6d2',
      fabric: '#5f7360', accent: '#8a3f36', blanket: '#8a3f36', linen: '#f3e9d4', rug: '#96493c', rugDark: '#d9c39a',
      bookA: '#7a2f2a', bookB: '#e0cfa4', bookC: '#3f5b50', bookD: '#a98445',
    },
  },
]
const white = { ...everywhere, plant: '#e2e1dc', screen: '#b9b9b5', boards: '#e0deda', tiles: '#e0deda', wall: '#eeede9', outer: '#eeede9', ceiling: '#f4f3f0' }
looks.push({
  id: 'plain',
  name: 'Plain',
  plain: true,
  colours: Object.fromEntries(Object.keys(looks[0].colours).map((part) => [part, white[part as keyof typeof white] ?? '#e8e7e2'])),
})

export const lookOf = (id?: string) => looks.find((look) => look.id === id) ?? looks[0]

/** How much of each colour of light a surface gives back. It's kept paler than the surface, as a camera would balance it. */
export const shineOf = (colour: string) => {
  const parts = [1, 3, 5].map((at) => (parseInt(colour.slice(at, at + 2), 16) / 255) ** 2.2)
  const grey = parts[0] * 0.21 + parts[1] * 0.72 + parts[2] * 0.07
  return parts.map((part) => grey + (part - grey) * 0.4) as Colour
}
