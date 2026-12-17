import {
  BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  PMREMGenerator, Scene, ShadowMaterial, SRGBColorSpace, Texture, type MeshStandardMaterialParameters, type WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { ceiling, type House } from './house.ts'
import { sunlight, type Light } from './light.ts'
import type { Look } from './looks.ts'
import type { Part } from './surfaces.ts'
import { boards, outside, tiles } from './textures.ts'

/** Surfaces take their light from the daylight worked out beforehand. Only the sun itself is added while drawing. */
function material(options: MeshStandardMaterialParameters) {
  const made = new MeshStandardMaterial({ roughness: 1, shadowSide: DoubleSide, ...options })
  made.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 daylight;\nvarying vec3 vDaylight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDaylight = daylight;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDaylight;')
      .replace(
        '#include <lights_fragment_maps>',
        '#include <lights_fragment_maps>\nirradiance += vDaylight;\niblIrradiance = vec3(0.0);\nradiance *= vDaylight * 0.16;',
      )
  }
  return made
}

/** Soft reflections for everything that shines a little. */
export function makeShine(renderer: WebGLRenderer) {
  const maker = new PMREMGenerator(renderer)
  const shine = maker.fromScene(new RoomEnvironment(), 0.04).texture
  maker.dispose()
  return shine
}
/** What every house has in common besides that: the garden behind the windows and the patterns of the floors. */
export const makeProps = (renderer: WebGLRenderer) => ({ shine: makeShine(renderer), garden: outside(), boards: boards(), tiles: tiles() })

export type Stage = ReturnType<typeof buildStage>

/** The picture of a plan, with the size its rooms were measured on. A large picture itself can have more pixels. */
export interface Paper {
  image: HTMLImageElement
  width: number
  height: number
}

/** The light of one style, for every part that was there when it was worked out. */
export interface Daylight extends Pick<Light, 'sun' | 'lamps'> {
  on: Map<Part, BufferAttribute>
}

export function buildStage(props: ReturnType<typeof makeProps>, house: House, { image, width, height }: Paper) {
  const scene = new Scene()
  scene.environment = props.shine

  const finish: Record<string, MeshStandardMaterialParameters> = {
    trim: { roughness: 0.55 },
    boards: { map: props.boards, roughness: 0.42 },
    tiles: { map: props.tiles, roughness: 0.3 },
    wood: { roughness: 0.5 },
    woodDark: { roughness: 0.5 },
    cabinet: { roughness: 0.5 },
    cabinetDark: { roughness: 0.5 },
    counter: { roughness: 0.3 },
    ceramic: { roughness: 0.15 },
    metal: { roughness: 0.35, metalness: 0.8 },
    metalLight: { roughness: 0.3 },
    metalMedium: { roughness: 0.4, metalness: 0.6 },
    metalDark: { roughness: 0.4, metalness: 0.4 },
    screen: { roughness: 0.12 },
    mirror: { roughness: 0.08 },
    glass: { roughness: 0.05, transparent: true, opacity: 0.25 },
    lamp: { emissive: '#ffe9c4', emissiveIntensity: 0.5 },
  }

  const inside = new Group()
  scene.add(inside)
  const materials = new Map<string, MeshStandardMaterial>()
  const meshes = new Map<Part, Mesh>()

  const [left, right, top, bottom] = [house.xs[0] + 1, house.xs[house.xs.length - 1] - 1, house.zs[0] + 1, house.zs[house.zs.length - 1] - 1]
  const reach = Math.hypot(right - left, bottom - top) / 2 + 1
  const sun = new DirectionalLight(new Color(...sunlight), 0) // it comes out once the daylight is known
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 })
  sun.shadow.bias = -0.0003
  sun.shadow.normalBias = 0.02
  sun.shadow.radius = 2.5
  scene.add(sun, sun.target)

  const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  // The sun would slip past the edge of the ceiling, so a hidden roof a little higher keeps it off the walls.
  for (const { box } of house.spaces) {
    const roof = new Mesh(flat, new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide }))
    roof.scale.set(box[2] - box[0] + 0.1, 1, box[3] - box[1] + 0.1)
    roof.position.set((box[0] + box[2]) / 2, house.ys[house.ys.length - 1] + 0.05, (box[1] + box[3]) / 2)
    roof.castShadow = true
    inside.add(roof)
  }
  const map = new Texture(image)
  Object.assign(map, { colorSpace: SRGBColorSpace, anisotropy: 8, needsUpdate: true })
  const paper = new Mesh(flat, new MeshBasicMaterial({ map, toneMapped: false }))
  paper.scale.set(width * house.scale, 1, height * house.scale)
  paper.position.set((width / 2 - house.middle[0]) * house.scale, -0.02, (height / 2 - house.middle[1]) * house.scale)
  const shade = new Mesh(flat, new ShadowMaterial({ opacity: 0.28 }))
  shade.scale.set(80, 1, 80)
  shade.position.y = -0.012
  shade.receiveShadow = true
  scene.add(paper, shade)

  const glow = new MeshBasicMaterial()
  const disc = new CylinderGeometry(0.2, 0.2, 0.05, 32)
  const lampsOf = new WeakMap<Daylight, Group>()
  let worn: { look?: Look; light?: Daylight; lamps?: Group } = {}

  return {
    scene,
    /** The house without its surroundings. */
    inside,
    meshes: () => [...meshes.values()],
    /** Puts the parts of a home on the stage, and takes away what isn't among them. They're evenly lit until `dress`. */
    fill(parts: Part[]) {
      for (const [part, mesh] of meshes) {
        if (parts.includes(part)) continue
        inside.remove(mesh)
        mesh.geometry.dispose()
        meshes.delete(part)
      }
      for (const part of parts) {
        if (meshes.has(part)) continue
        const shape = new BufferGeometry()
        shape.setAttribute('position', new BufferAttribute(part.position, 3))
        shape.setAttribute('normal', new BufferAttribute(part.normal, 3))
        shape.setAttribute('uv', new BufferAttribute(part.uv, 2))
        shape.setAttribute('daylight', new BufferAttribute(new Float32Array(part.position.length).fill(2), 3))
        shape.setIndex(new BufferAttribute(part.index, 1))
        if (!materials.has(part.name)) materials.set(part.name, material({ name: part.name, ...finish[part.name] }))
        const mesh = new Mesh(shape, materials.get(part.name))
        mesh.castShadow = part.name !== 'glass'
        mesh.receiveShadow = true
        meshes.set(part, mesh)
        inside.add(mesh)
      }
      worn = { lamps: worn.lamps }
    },
    /** Gives the house the colours and the light of a style. */
    dress(look: Look, light?: Daylight) {
      if (look !== worn.look) {
        for (const [name, material] of materials) {
          material.color.set(look.colours[name])
          const map = look.plain ? null : (finish[name]?.map ?? null)
          if (material.map !== map) Object.assign(material, { map, needsUpdate: true })
        }
        glow.color.set(look.colours.lamp)
      }
      if (light && light !== worn.light) {
        for (const [part, { geometry }] of meshes) {
          const found = light.on.get(part)
          if (found) geometry.setAttribute('daylight', found)
        }
        sun.position.set(...light.sun).multiplyScalar(30)
        sun.intensity = 1
        let lamps = lampsOf.get(light)
        if (!lamps) {
          lampsOf.set(light, (lamps = new Group()))
          for (const [x, z] of light.lamps) {
            const lamp = new Mesh(disc, glow)
            lamp.position.set(x, ceiling - 0.025, z)
            lamps.add(lamp)
          }
        }
        if (worn.lamps) inside.remove(worn.lamps)
        inside.add(lamps)
        worn.lamps = lamps
      }
      worn = { ...worn, look, light: light ?? worn.light }
    },
    /** Standing in the house there's a garden around it. From above, the plan itself lies under it. */
    goInside(within: boolean) {
      scene.background = within ? props.garden : null
      shade.visible = paper.visible = !within
    },
    dispose() {
      scene.traverse((one) => {
        if (one instanceof Mesh) {
          one.geometry.dispose()
          one.material.dispose()
        }
      })
      disc.dispose()
      glow.dispose()
      map.dispose()
      sun.dispose()
    },
  }
}
