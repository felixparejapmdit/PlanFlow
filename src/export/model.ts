import {
  AnimationClip, BufferGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, DirectionalLight, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, QuaternionKeyframeTrack, Scene, SRGBColorSpace, VectorKeyframeTrack,
} from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { fps, poseAt } from '../path/route.ts'
import { ceiling } from '../scene/house.ts'
import { angleOf, stand, type View } from '../scene/view.ts'
import type { Film } from './film.ts'
import { ink, label, loadFonts, makeCard } from './sheet.ts'

const away = 0.1 // metres from the camera to its card, which is closer than it ever gets to a wall

/** The house with the camera that walks through it, in one file for Blender and other 3D programs. */
export async function makeModel(view: View, { shape, walk, house, paper, name }: Film) {
  await loadFonts()
  const scene = new Scene()
  Object.assign(scene, { name, userData: { label } })

  const { meshes, light } = view.model()
  const home = named('House', new Group())
  scene.add(home)
  for (const { geometry, material } of meshes) {
    const form = new BufferGeometry() // without the daylight, which other programs work out themselves
    for (const part of ['position', 'normal', 'uv']) form.setAttribute(part, geometry.getAttribute(part))
    home.add(named((material as MeshStandardMaterial).name, new Mesh(form.setIndex(geometry.index), material)))
  }
  const glow = new MeshStandardMaterial({ name: 'ceilingLamp', emissive: '#ffe9c4', emissiveIntensity: 12 })
  for (const [x, z] of light?.lamps ?? []) {
    const lamp = named('Ceiling lamp', new Mesh(new CylinderGeometry(0.2, 0.2, 0.05, 32), glow))
    lamp.position.set(x, ceiling - 0.025, z)
    home.add(lamp)
  }
  if (light) {
    const sun = named('Sun', new DirectionalLight('#fff3df', 3))
    sun.add(sun.target)
    sun.target.position.set(0, 0, -1)
    sun.position.set(...light.sun).multiplyScalar(30)
    sun.lookAt(0, 0, 0)
    scene.add(sun)
  }

  // The plan lies under the house at its real size, and travels with the camera as a card in the corner of its picture.
  const { card, block, plan, spot } = makeCard(shape, house, paper, name, walk.line)
  const map = new CanvasTexture(card)
  Object.assign(map, { colorSpace: SRGBColorSpace, userData: { mimeType: 'image/jpeg' } })
  const print = new MeshBasicMaterial({ name: 'plan', map })
  const sheet = (unit: number) => new Mesh(new PlaneGeometry(block[2] * unit, block[3] * unit), print)
  const metre = (paper.width * house.scale) / plan[2] // metres for one pixel of the card
  const under = named('Plan', sheet(metre))
  const [midX, midZ] = [0, 1].map((c) => ([paper.width, paper.height][c] / 2 - house.middle[c]) * house.scale + (block[c] + block[c + 2] / 2 - plan[c] - plan[c + 2] / 2) * metre)
  under.position.set(midX, -0.02, midZ)
  under.rotation.x = -Math.PI / 2
  scene.add(under)

  const camera = named('Walk', new PerspectiveCamera(angleOf(shape.width / shape.height), shape.width / shape.height, 0.05, 300))
  camera.userData = { width: shape.width, height: shape.height, fps }
  scene.add(camera)
  const pixel = (2 * away * Math.tan(MathUtils.degToRad(camera.fov / 2))) / shape.height
  const small = Math.min(1, (0.45 * shape.width) / block[2]) // it doesn't cover more than it has to
  const held = named('Card', sheet(pixel * small))
  held.userData = { width: block[2] * small, height: block[3] * small } // in pixels of the picture, like the camera
  const edge = block[0]
  held.position.set((edge + (block[2] * small) / 2 - shape.width / 2) * pixel, (edge + (block[3] * small) / 2 - shape.height / 2) * pixel, -away)
  camera.add(held)
  const marker = named('Marker', new Mesh(new CircleGeometry(12 * pixel * small, 32), new MeshBasicMaterial({ name: 'route', color: ink.route })))
  held.add(marker)

  const count = walk.frames.length / 3
  const [places, turns, spots] = [3, 4, 3].map((size) => new Float32Array(count * size))
  for (let i = 0; i < count; i++) {
    const pose = poseAt(walk, i)
    stand(camera, pose)
    camera.position.toArray(places, i * 3)
    camera.quaternion.toArray(turns, i * 4)
    const [x, y] = spot([pose[0], pose[1]])
    marker.position.set((x - block[0] - block[2] / 2) * pixel * small, (block[1] + block[3] / 2 - y) * pixel * small, away / 100)
    marker.position.toArray(spots, i * 3)
  }
  stand(camera, poseAt(walk, 0))
  const times = Float32Array.from({ length: count }, (_, i) => i / fps)
  const clip = new AnimationClip('Walk', -1, [
    new VectorKeyframeTrack('Walk.position', times, places),
    new QuaternionKeyframeTrack('Walk.quaternion', times, turns),
    new VectorKeyframeTrack('Marker.position', times, spots),
  ])
  const file = await new GLTFExporter().parseAsync(scene, { binary: true, animations: [clip] })
  return new Blob([file as ArrayBuffer], { type: 'model/gltf-binary' })
}

const named = <Kind extends { name: string }>(name: string, one: Kind) => Object.assign(one, { name })
