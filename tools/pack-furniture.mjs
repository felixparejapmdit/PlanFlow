// Packs the furniture PlanFlow uses out of Kenney's Furniture Kit 2.0 into one small file.
// Unpack the kit from https://kenney.nl/assets/furniture-kit, then: node tools/pack-furniture.mjs "<kit>/Models/GLTF format"
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { Box3, BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const kitchen = { wood: 'cabinet', woodDark: 'cabinetDark', metal: 'counter' }
const bathroom = { carpetWhite: 'ceramic' }
const seat = { carpet: 'fabric', carpetBlue: 'accent' }
const bed = { carpet: 'blanket', metal: 'metalMedium' }
const books = { carpetDarker: 'bookA', carpetWhite: 'bookB', plant: 'bookC', metal: 'bookD' }
const rug = { carpet: 'rug', carpetDarker: 'rugDark' }
const screen = { metal: 'screen' }

/** PlanFlow's names, the kit's names, and materials that need a colour of their own. */
const models = {
  armchair: ['loungeDesignChair', seat], bath: ['bathtub', bathroom], bedDouble: ['bedDouble', bed], bedSingle: ['bedSingle', bed],
  bedside: ['cabinetBedDrawerTable'], bench: ['benchCushion', seat], books: ['books', books], bookcase: ['bookcaseClosedWide'],
  chair: ['chairCushion', seat], coatRack: ['coatRackStanding'], coffeeTable: ['tableCoffee'], counter: ['kitchenCabinet', kitchen],
  counterDrawers: ['kitchenCabinetDrawer', kitchen], counterSink: ['kitchenSink', kitchen], cooker: ['kitchenStoveElectric', kitchen],
  cupboard: ['kitchenCabinetUpperDouble', { wood: 'cabinet', woodDark: 'cabinetDark' }], desk: ['desk'], deskChair: ['chairDesk', seat], dryer: ['dryer'],
  floorLamp: ['lampRoundFloor'], fridge: ['kitchenFridge'], hood: ['hoodModern'], laptop: ['laptop', screen], mirror: ['bathroomMirror', { metal: 'mirror' }],
  plant: ['pottedPlant'], plantSmall: ['plantSmall1'], rug: ['rugRectangle', rug], rugRound: ['rugRound', rug], shower: ['shower', bathroom],
  sideTable: ['sideTable'], sink: ['bathroomSinkSquare', bathroom], sofa: ['loungeSofa', seat], table: ['table'], tableLamp: ['lampRoundTable'],
  tableRound: ['tableRound'], television: ['televisionModern', screen], televisionCabinet: ['cabinetTelevision'], toilet: ['toiletSquare', bathroom],
  wardrobe: ['bookcaseClosedDoors'], washer: ['washer'],
}
/** Books on the shelves of the bookcase: across, shelf height, width, all as parts of its size. */
const shelved = [[-0.3, 0.089, 0.3], [0.03, 0.089, 0.28], [-0.12, 0.392, 0.3], [0.31, 0.392, 0.26], [-0.31, 0.696, 0.24], [0.2, 0.696, 0.3]]

const folder = process.argv[2]
const parts = {}
for (const [name, [kitName, renamed = {}]] of Object.entries(models)) parts[name] = await read(kitName, renamed)
for (const [x, y, wide] of shelved) {
  for (const [material, shape] of Object.entries(parts.books)) {
    ;(parts.bookcase[material] ??= []).push(shape[0].clone().scale(wide, 0.13, 0.55).translate(x, y, 0.05))
  }
}

const kit = new Group()
for (const [name, shapes] of Object.entries(parts)) {
  const model = new Group()
  model.name = name
  for (const [material, pieces] of Object.entries(shapes)) {
    const mesh = new Mesh(small(mergeGeometries(pieces)), new MeshStandardMaterial({ name: material }))
    mesh.name = `${name}-${material}`
    model.add(mesh)
  }
  kit.add(model)
}

// The exporter expects a browser's FileReader.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
console.warn = () => {} // it notes that the rounded directions aren't exactly one long
const file = await new GLTFExporter().parseAsync([...kit.children], { binary: true })
mkdirSync('public/furniture', { recursive: true })
writeFileSync('public/furniture/kit.glb', Buffer.from(file))
console.log(`${Object.keys(models).length} models, ${Math.round(file.byteLength / 1024)} KB`)

/** Reads a model and fits it into a box of one by one by one, standing on 0. */
async function read(kitName, renamed) {
  const { buffer, byteOffset, length } = readFileSync(`${folder}/${kitName}.glb`)
  const { scene } = await new GLTFLoader().parseAsync(buffer.slice(byteOffset, byteOffset + length), '')
  scene.updateMatrixWorld(true)
  const box = new Box3().setFromObject(scene)
  const size = box.getSize(new Vector3())
  const shapes = {}
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return
    const shape = new BufferGeometry()
    for (const part of ['position', 'normal']) shape.setAttribute(part, mesh.geometry.attributes[part].clone())
    shape.setIndex(mesh.geometry.index ?? [...Array(mesh.geometry.attributes.position.count).keys()])
    shape.applyMatrix4(mesh.matrixWorld)
    shape.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2).scale(1 / size.x, 1 / size.y, 1 / size.z)
    const material = renamed[mesh.material.name] ?? (mesh.material.name === '_defaultMat' ? 'linen' : mesh.material.name === 'carpetWhite' ? 'linen' : mesh.material.name)
    ;(shapes[material] ??= []).push(shape)
  })
  return shapes
}

/** Two bytes per position and one per direction are plenty for furniture. */
function small(shape) {
  const whole = (attribute, Kind, most) => new BufferAttribute(Kind.from(attribute.array, (value) => Math.round(Math.max(-1, Math.min(1, value)) * most)), 3, true)
  const index = [...shape.index.array]
  return new BufferGeometry()
    .setAttribute('position', whole(shape.attributes.position, Int16Array, 32767))
    .setAttribute('normal', whole(shape.attributes.normal, Int8Array, 127))
    .setIndex(index)
}
