import { Mesh, type MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { sizes, type Model, type Piece } from './furniture.ts'
import type { House } from './house.ts'
import { emptySurface, type Surfaces } from './surfaces.ts'

interface Shape {
  material: string
  position: number[]
  normal: number[]
  index: ArrayLike<number>
}
/** The shapes of each model, in a box of one by one by one that stands on 0. */
export type Kit = Map<Model, Shape[]>

/** Reads the one file with all the furniture, made by `tools/pack-furniture.mjs`. */
export async function readKit(file: ArrayBuffer): Promise<Kit> {
  const { scene } = await new GLTFLoader().parseAsync(file, '')
  const numbers = (of: { count: number; getComponent: (i: number, c: number) => number }) =>
    Array.from({ length: of.count * 3 }, (_, i) => of.getComponent(Math.floor(i / 3), i % 3))
  return new Map(
    scene.children.map((model) => [
      model.name as Model,
      model.children.flatMap((one) =>
        one instanceof Mesh
          ? [{
              material: (one.material as MeshStandardMaterial).name,
              position: numbers(one.geometry.attributes.position),
              normal: numbers(one.geometry.attributes.normal),
              index: one.geometry.index!.array,
            }]
          : [],
      ),
    ]),
  )
}

/** Adds the furniture of every room to the surfaces of the house. */
export function coverFurniture(to: Surfaces, house: House, furniture: Piece[][], kit: Kit) {
  furniture.forEach((pieces, room) => {
    const { box } = house.spaces[room]
    const [midX, midZ] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]
    pieces.forEach(({ model, x, y, z, turn }, i) => {
      const size = sizes[model]
      const [cos, sin] = [[1, 0], [0, 1], [-1, 0], [0, -1]][turn]
      for (const { material, position, normal, index } of kit.get(model) ?? []) {
        const surface = (to[material] ??= emptySurface())
        const first = surface.position.length / 3
        for (let n = 0; n < position.length; n += 3) {
          const [px, py, pz] = [position[n] * size[0], position[n + 1] * size[1], position[n + 2] * size[2]]
          let [nx, ny, nz] = [normal[n] / size[0], normal[n + 1] / size[1], normal[n + 2] / size[2]]
          const long = Math.hypot(nx, ny, nz) || 1
          ;[nx, ny, nz] = [(cos * nx + sin * nz) / long, ny / long, (cos * nz - sin * nx) / long]
          const at = [midX + x + cos * px + sin * pz, y + py, midZ + z + cos * pz - sin * px]
          surface.position.push(...at)
          surface.normal.push(nx, ny, nz)
          surface.sample.push(at[0] + nx * 0.02, at[1] + ny * 0.02, at[2] + nz * 0.02)
          surface.uv.push(0, 0)
          surface.room.push(room)
          surface.piece.push(room * 1000 + i)
        }
        for (const n of index as Uint16Array) surface.index.push(first + n)
      }
    })
  })
}
