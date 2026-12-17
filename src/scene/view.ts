import { ACESFilmicToneMapping, BufferAttribute, MathUtils, PCFShadowMap, PerspectiveCamera, Raycaster, Spherical, Vector2, Vector3, WebGLRenderer } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { explorer, eyes, fps, nearest, opening, poseAt, turnTo, type Pose, type Walk } from '../path/route.ts'
import { blockersOf, type Piece } from './furniture.ts'
import { ceiling, isIn, type House } from './house.ts'
import type { Light } from './light.ts'
import { shineOf, type Look } from './looks.ts'
import { coverFurniture, readKit, type Kit } from './models.ts'
import { buildStage, makeProps, makeShine, type Daylight, type Paper, type Stage } from './stage.ts'
import { coverHouse, floorOf, pack, type Part } from './surfaces.ts'

export interface Home {
  house: House
  furniture: Piece[][]
}

/** What the view is showing right now. */
export interface Moment {
  /** The house there is to see, once there's something to see. */
  house?: House
  /** What's in sight with its own daylight. */
  shown?: { home: Home; look: Look }
  place: 'above' | 'inside'
  playing: boolean
  /** How far the guided walk is, also while the camera has left it. */
  frame: number
  pose?: Pose
  /** The daylight is still being worked out. */
  lighting: boolean
}

const fromAbove = 45 // degrees
const usualTilt = -0.07
const level = 1.2 // radians, as far as one can look up or down

/** Gets going and stops gently. */
const gently = (part: number) => part * part * (3 - 2 * part)

/** Wide pictures show a room best with a wide angle from side to side, tall ones from top to bottom. */
export const angleOf = (aspect: number) => MathUtils.clamp(MathUtils.mapLinear(Math.log(aspect), Math.log(9 / 16), Math.log(16 / 9), 78, 58), 58, 78)

/** Puts the camera where someone stands. */
export function stand(camera: PerspectiveCamera, [x, z, angle]: Pose, tilt = usualTilt) {
  camera.position.set(x, eyes, z)
  camera.rotation.set(tilt, angle + Math.PI, 0, 'YXZ')
}

export type View = ReturnType<typeof createView>

/** The 3D view. It owns its canvas, and draws only when something has changed. Throws where 3D isn't possible. */
export function createView() {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.85
  const canvas = renderer.domElement
  const camera = new PerspectiveCamera(fromAbove, 1, 0.05, 300)
  const lens = camera.clone() // for films and pictures, so the view stays where it is
  const orbit = new OrbitControls(camera, canvas)
  Object.assign(orbit, { enableDamping: true, enablePan: false, maxPolarAngle: 1.45, minDistance: 3 })
  const props = makeProps(renderer)
  const still = matchMedia('(prefers-reduced-motion: reduce)')

  let home: Home | undefined
  let wanted: { home: Home; parts: Part[] } | undefined // what to show as soon as its light is there
  let paper: Paper | undefined
  let stage: Stage | undefined
  let main: { look: Look; light?: Daylight } | undefined
  let other: typeof main // a second style, to the right of `cut`
  let cut = 0.5
  let walk: Walk | undefined
  let expected: number | undefined // the stop to go to when the walk has changed
  let around: ReturnType<typeof explorer> | undefined
  const guide = () => (around ??= explorer(home!.house, home!.furniture))
  let tilt = usualTilt
  let size = [0, 0] // of the canvas on the page
  let overview = new Vector3() // where the camera was before it went inside
  let turned = false // the user has turned the house, so it isn't put back in the middle

  let moment: Moment = { place: 'above', playing: false, frame: 0, lighting: true }
  const listeners = new Set<() => void>()
  const update = (part: Partial<Moment>) => {
    moment = { ...moment, ...part }
    for (const tell of listeners) tell()
  }

  // Drawing. One thing moves at a time, and every frame gives it the seconds since the last one.
  let asked = 0
  let last = 0
  let act: ((passed: number) => boolean) | undefined
  const keys = new Set<string>()
  const redraw = () => {
    asked ||= requestAnimationFrame(frame)
  }
  const begin = (next: typeof act) => {
    act = next
    last = 0
    redraw()
  }
  function frame(now: number) {
    asked = 0
    const passed = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    if (act && !act(passed)) act = undefined
    if (keys.size) stroll(passed)
    if (moment.place === 'above' && !act) orbit.update()
    draw()
    if (act || keys.size) redraw()
    else last = 0
  }
  function draw(by = camera) {
    if (!stage || !main) return
    stage.goInside(by.position.y < ceiling)
    stage.dress(main.look, main.light)
    renderer.render(stage.scene, by)
    if (!other || by !== camera) return
    stage.dress(other.look, other.light)
    renderer.setScissorTest(true)
    renderer.setScissor(size[0] * cut, 0, size[0], size[1])
    renderer.render(stage.scene, by)
    renderer.setScissorTest(false)
  }
  orbit.addEventListener('change', redraw)

  /** Moves something from 0 to 1, or at once for people who prefer less motion. */
  const glide = (seconds: number, move: (part: number) => void, done?: () => void) => {
    let time = 0
    const step = (passed: number) => {
      time += still.matches ? seconds : passed
      const part = Math.min(1, time / seconds)
      move(part)
      if (part < 1) return true
      act = undefined
      done?.()
      return act !== undefined // what's done may have begun something new
    }
    begin(step)
  }

  const setAngle = (angle: number, to = camera) => {
    to.fov = angle
    to.updateProjectionMatrix()
  }
  const put = (pose: Pose) => {
    const angle = angleOf(camera.aspect)
    if (camera.fov !== angle) setAngle(angle)
    stand(camera, pose, tilt)
    update({ pose })
  }

  /** The place above the house from which all of it is in sight. */
  function outlook(aspect = camera.aspect, turn = -0.35, down = 0.62) {
    const { xs, zs } = home!.house
    const from = new Vector3().setFromSphericalCoords(1, down, turn)
    const right = new Vector3(0, 1, 0).cross(from).normalize()
    const up = from.clone().cross(right)
    const tall = Math.tan(MathUtils.degToRad(45 / 2)) * 0.88
    let far = 0
    for (const x of [xs[0] + 1, xs[xs.length - 1] - 1]) {
      for (const y of [0, ceiling]) {
        for (const z of [zs[0] + 1, zs[zs.length - 1] - 1]) {
          const corner = new Vector3(x, y, z)
          far = Math.max(far, corner.dot(from) + Math.max(Math.abs(corner.dot(up)) / tall, Math.abs(corner.dot(right)) / tall / aspect))
        }
      }
    }
    return from.multiplyScalar(far)
  }
  const lookDown = (from: Vector3, by = camera) => {
    by.position.copy(from)
    by.lookAt(0, 0, 0)
  }

  const growTo = (height: number) => {
    if (!stage || stage.inside.scale.y === height) return
    stage.inside.scale.y = height
    renderer.shadowMap.needsUpdate = true
  }
  /** One moment while the walls rise out of the plan, and the camera leans over. */
  function rise(part: number, by = camera, turn?: number) {
    const [start, end] = [outlook(by.aspect, 0, 0.02), outlook(by.aspect, turn)].map((at) => new Spherical().setFromVector3(at))
    const at = new Spherical()
    for (const key of ['radius', 'phi', 'theta'] as const) at[key] = start[key] + (end[key] - start[key]) * gently(part)
    growTo(Math.max(0.001, gently(part)))
    lookDown(new Vector3().setFromSpherical(at), by)
  }

  /** The straight way to another place and angle. `aim` puts the camera there. */
  function flight(aim: () => void, angle: number) {
    const from = { at: camera.position.clone(), facing: camera.quaternion.clone(), angle: camera.fov }
    aim()
    const to = { at: camera.position.clone(), facing: camera.quaternion.clone() }
    return (part: number) => {
      camera.position.lerpVectors(from.at, to.at, gently(part))
      camera.quaternion.slerpQuaternions(from.facing, to.facing, gently(part))
      setAngle(from.angle + (angle - from.angle) * gently(part))
    }
  }
  /** The way from above into a room. The camera circles down to where it's going to stand, so the house stays in sight. */
  function descent(from: Vector3, [x, z, angle]: Pose, leaning: number, by = camera) {
    const start = new Spherical().setFromVector3(from)
    const turn = nearest(angle + Math.PI, start.theta) - start.theta
    return (part: number) => {
      const gone = gently(part)
      const down = start.phi + (Math.PI / 2 + leaning - start.phi) * gone ** 3
      by.position.setFromSphericalCoords(start.radius * (1 - gone) ** 2, down, start.theta + turn * gone)
      by.position.addScaledVector(new Vector3(x, eyes, z), gone)
      by.rotation.set(down - Math.PI / 2, start.theta + turn * gone, 0, 'YXZ')
      setAngle(fromAbove + (angleOf(by.aspect) - fromAbove) * gone, by)
    }
  }
  function goTo(pose: Pose, done?: () => void) {
    const near = moment.place === 'inside' && Math.hypot(camera.position.x - pose[0], camera.position.z - pose[1]) < 0.05
    const above = moment.place === 'above' && !act
    if (above) overview = camera.position.clone()
    growTo(1)
    orbit.enabled = false
    tilt = usualTilt
    update({ place: 'inside', pose })
    if (above) glide(1.5, descent(overview, pose, tilt), done)
    else glide(near ? 0.4 : 1.2, flight(() => stand(camera, pose), angleOf(camera.aspect)), done)
  }

  /** Keeps walking along a line of points 5 cm apart. */
  function follow(way: [number, number][]) {
    let gone = 0
    let angle = moment.pose![2]
    const long = (way.length - 1) * 0.05
    if (still.matches) return put([...way[way.length - 1], angle])
    begin((passed) => {
      gone = Math.min(long, gone + passed * 1.9)
      const spot = way[Math.min(way.length - 1, Math.round(gone / 0.05))]
      const ahead = way[Math.min(way.length - 1, Math.round(gone / 0.05) + 16)]
      if (Math.hypot(ahead[0] - spot[0], ahead[1] - spot[1]) > 0.25) {
        const goal = nearest(turnTo(spot, ahead), angle)
        angle += MathUtils.clamp(goal - angle, -2.4 * passed, 2.4 * passed)
      }
      put([...spot, angle])
      return gone < long
    })
  }

  /** Walks and turns for as long as arrow keys are held. */
  function stroll(passed: number) {
    const way = (key: string, other: string) => (keys.has(key) ? 1 : 0) - (keys.has(other) ? 1 : 0)
    if (moment.place === 'above') {
      const at = new Spherical().setFromVector3(camera.position)
      at.theta += way('ArrowRight', 'ArrowLeft') * passed * 1.5
      at.phi = MathUtils.clamp(at.phi + way('ArrowDown', 'ArrowUp') * passed, 0.02, orbit.maxPolarAngle)
      turned = true
      return lookDown(new Vector3().setFromSpherical(at))
    }
    const [x, z, angle] = moment.pose!
    const facing = angle + way('ArrowLeft', 'ArrowRight') * passed * 1.7
    const step = way('ArrowUp', 'ArrowDown') * passed * 1.6
    const [nx, nz] = [x + Math.sin(facing) * step, z + Math.cos(facing) * step]
    // Someone who walks into a wall at an angle slides along it.
    const spot = ([[nx, nz], [nx, z], [x, nz]] as [number, number][]).find((at) => guide().isFree(at)) ?? [x, z]
    put([...spot, facing])
  }

  // Dragging and tapping.
  const ray = new Raycaster()
  let held: { x: number; y: number; moved: boolean } | undefined
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) {
      held = undefined
      return
    }
    held = { x: event.clientX, y: event.clientY, moved: false }
    if (moment.place === 'inside') canvas.setPointerCapture(event.pointerId)
  })
  canvas.addEventListener('pointermove', (event) => {
    if (!held || !event.isPrimary) return
    const [dx, dy] = [event.clientX - held.x, event.clientY - held.y]
    if (!held.moved && Math.hypot(dx, dy) < 6) return
    if (moment.place === 'above') {
      turned = held.moved = true
      return
    }
    held = { x: event.clientX, y: event.clientY, moved: true }
    stop()
    const pixel = MathUtils.degToRad(camera.fov) / canvas.clientHeight
    tilt = MathUtils.clamp(tilt + dy * pixel, -level, level)
    const [x, z, angle] = moment.pose!
    put([x, z, angle + dx * pixel])
    redraw()
  })
  canvas.addEventListener('pointerup', (event) => {
    if (held && !held.moved) tap(event)
    held = undefined
  })
  canvas.addEventListener('pointercancel', () => (held = undefined))
  canvas.addEventListener('keydown', (event) => {
    if (!event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault() // the page would scroll
    if (!keys.size) stop()
    keys.add(event.key)
    redraw()
  })
  canvas.addEventListener('keyup', ({ key }) => keys.delete(key))
  canvas.addEventListener('blur', () => keys.clear())

  function tap({ clientX, clientY }: PointerEvent) {
    if (!stage || !home) return
    const { left, top, width, height } = canvas.getBoundingClientRect()
    ray.setFromCamera(new Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2), camera)
    const hit = ray.intersectObjects(stage.meshes(), false)[0]?.point
    if (!hit) return
    if (moment.place === 'above') {
      const room = home.house.spaces.findIndex(({ box }) => isIn(box, hit.x, hit.z))
      if (room >= 0) goTo(guide().view(room))
      return
    }
    stop()
    const way = guide().way([moment.pose![0], moment.pose![1]], [hit.x, hit.z])
    if (way && way.length > 2) follow(way)
  }

  function stop() {
    act = undefined
    growTo(1)
    if (moment.playing) update({ playing: false })
  }
  /** Shows one moment of the guided walk. */
  function seek(frame: number) {
    if (!walk?.frames.length) return
    stop()
    update({ frame })
    if (moment.place === 'above') return goTo(poseAt(walk, frame))
    tilt = usualTilt
    put(poseAt(walk, frame))
    redraw()
  }

  // Rooms whose furniture stays the same keep their parts, and with them their light.
  let covered: { house: House; kit?: Kit; base: Part[]; rooms: Map<Piece[], Part[]> } | undefined
  function partsOf({ house, furniture }: Home, kit?: Kit) {
    const old = covered?.house === house && covered.kit === kit ? covered : undefined
    const rooms = furniture.map((pieces, room) => [pieces, old?.rooms.get(pieces) ?? (kit ? pack(coverFurniture(house, room, pieces, kit)) : [])] as const)
    covered = { house, kit, base: old?.base ?? pack(coverHouse(house)), rooms: new Map(rooms) }
    return [...covered.base, ...rooms.flatMap(([, parts]) => parts)]
  }

  // The daylight of a house in one style takes a second or two, so it's worked out aside and kept.
  const lights = new Map<string, { home: Home; light: Daylight }>()
  const working = new Map<string, { home: Home; light: Promise<Daylight | undefined>; worker: Worker }>()
  function lightIn(style: Look, next: Home, parts: Part[]) {
    const [known, busy] = [lights.get(style.id), working.get(style.id)]
    if (known?.home === next) return known.light
    if (busy?.home === next) return busy.light
    busy?.worker.terminate()
    const { house, furniture } = next
    const old = known?.home.house === house ? known : undefined
    const changed = furniture.flatMap((pieces, room) => (pieces === old?.home.furniture[room] ? [] : [room]))
    const places = parts.filter((part) => !old?.light.on.has(part) || covered!.base.includes(part))
    const worker = new Worker(new URL('./light.worker.ts', import.meta.url), { type: 'module' })
    const light = new Promise<Daylight | undefined>((done) => {
      worker.onmessage = ({ data: { daylight, ...rest } }: MessageEvent<Light>) => {
        const on = new Map(parts.map((part) => [part, places.includes(part) ? new BufferAttribute(daylight[places.indexOf(part)], 3) : old!.light.on.get(part)!]))
        lights.set(style.id, { home: next, light: { ...rest, on } })
        done(lights.get(style.id)!.light)
        working.delete(style.id)
        worker.terminate()
      }
      worker.onerror = () => done(undefined) // without it the rooms are evenly lit
    })
    const floors = house.spaces.map(({ kind }) => shineOf(style.colours[floorOf(kind)]))
    const again = old && { rooms: changed, daylight: places.map((part) => old.light.on.get(part)?.array) }
    worker.postMessage([house, blockersOf(house, furniture), floors, shineOf(style.colours.wall), places, again])
    working.set(style.id, { home: next, light, worker })
    return light
  }

  let settling = 0
  /** Works out the light of the styles in sight, and then shows it together with the furniture it was made for. */
  async function settle() {
    const call = ++settling
    const { home: next, parts } = wanted!
    update({ lighting: true })
    const [light, second] = await Promise.all([main, other].map((one) => one && lightIn(one.look, next, parts)))
    if (call !== settling) return
    if (next !== home) {
      stage!.fill(parts)
      home = next
      around = undefined
      // Someone who'd now stand in a sofa steps aside.
      const [room] = moment.pose && !act && !guide().isFree([moment.pose[0], moment.pose[1]]) ? next.house.spaces.flatMap(({ box }, i) => (isIn(box, moment.pose![0], moment.pose![1]) ? [i] : [])) : []
      if (room !== undefined) put(guide().view(room))
    }
    main!.light = light
    if (other) other.light = second
    renderer.shadowMap.needsUpdate = true
    redraw()
    update({ lighting: false, shown: { home, look: main!.look } })
  }

  // A phone can take the graphics away from a page in the background. Most of it comes back by itself.
  canvas.addEventListener('webglcontextrestored', () => {
    props.shine = makeShine(renderer)
    if (stage) stage.scene.environment = props.shine
    renderer.shadowMap.needsUpdate = true
    redraw()
  })

  let kit: Promise<Kit | undefined> | undefined
  const loadKit = () =>
    (kit ??= fetch(`${import.meta.env.BASE_URL}furniture/kit.glb`)
      .then(async (answer) => readKit(await answer.arrayBuffer()))
      .catch(() => (kit = undefined))) // without furniture there's still a house

  function resize(width: number, height: number) {
    if (!width || !height) return
    size = [width, height]
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    setAngle(moment.place === 'above' ? fromAbove : angleOf(camera.aspect))
    if (!act) growTo(1) // a film can have been stopped halfway up
    if (home && moment.place === 'above' && !turned && !act) lookDown(outlook())
    draw() // a resized canvas is empty, and waiting for the next frame would flicker
  }

  let calls = 0
  return {
    canvas,
    /** For `useSyncExternalStore`. */
    subscribe(tell: () => void) {
      listeners.add(tell)
      return () => void listeners.delete(tell)
    },
    moment: () => moment,

    /** Shows a house in a style. The walls rise the first time a plan is shown. */
    async show(next: Home, style: Look, plan: Paper) {
      const call = ++calls
      update({ lighting: true })
      const [models] = await Promise.all([loadKit(), plan.image.decode()])
      if (call !== calls) return
      const parts = partsOf(next, models)
      wanted = { home: next, parts }
      main = { look: style, light: main?.light }
      if (next.house !== home?.house) {
        const fresh = plan !== paper
        home = next
        paper = plan
        around = undefined
        for (const { worker } of working.values()) worker.terminate()
        working.clear()
        lights.clear()
        main.light = undefined
        stage?.dispose()
        stage = buildStage(props, next.house, plan)
        stage.fill(parts)
        act = undefined
        turned = false
        orbit.enabled = true
        const { xs, zs } = next.house
        orbit.maxDistance = 5 * Math.max(xs[xs.length - 1] - xs[0], zs[zs.length - 1] - zs[0])
        setAngle(fromAbove)
        renderer.shadowMap.needsUpdate = true
        update({ house: next.house, place: 'above', playing: false, pose: undefined })
        if (fresh) glide(1.8, rise)
        else lookDown(outlook())
      }
      redraw()
      return settle()
    },

    /** Shows a second style to the right of a line, which lies at a part of the width. */
    compare(style?: Look) {
      other = style && { look: style, light: style.id === other?.look.id ? other.light : undefined }
      redraw()
      if (wanted) settle()
    },
    divide(at: number) {
      cut = at
      redraw()
    },

    setWalk(next: Walk) {
      if (next === walk) return
      walk = next
      stop()
      update({ frame: Math.max(0, Math.min(moment.frame, next.frames.length / 3 - 1)) })
      const stopped = next.stops.find(({ index }) => index === expected)
      expected = undefined
      if (stopped) seek(stopped.frame)
    },
    /** Says that the walk is about to change, and which of its stops to show then. */
    expect(index: number) {
      expected = index
    },

    play() {
      if (!walk?.frames.length) return
      const end = walk.frames.length / 3 - 1
      let at = moment.frame >= end ? 0 : moment.frame
      const go = () =>
        begin((passed) => {
          at = Math.min(end, at + passed * fps)
          update({ frame: at, playing: at < end })
          put(poseAt(walk!, at))
          return at < end
        })
      tilt = usualTilt
      goTo(poseAt(walk, at), go)
      update({ playing: true })
    },
    pause: stop,
    seek,
    goInside() {
      if (moment.place === 'above' && walk?.frames.length) goTo(poseAt(walk, moment.frame))
    },
    goAbove() {
      if (moment.place === 'above') return
      stop()
      if (!turned) overview = outlook()
      update({ place: 'above', pose: undefined })
      const [{ x, y, z }, { x: leaning, y: facing }] = [camera.position, camera.rotation]
      const down = descent(overview, [x, z, facing - Math.PI], leaning)
      const up = y === eyes ? (part: number) => down(1 - part) : flight(() => lookDown(overview), fromAbove)
      glide(1.5, up, () => (orbit.enabled = true))
    },

    /** Goes to where a room looks best from. */
    visit(room: number) {
      if (!home) return
      if (moment.place === 'above' && !act) overview = camera.position.clone()
      stop()
      orbit.enabled = false
      tilt = usualTilt
      update({ place: 'inside' })
      put(guide().view(room))
      redraw()
    },

    /**
     * Draws pictures at a size of their own: of rooms, from where they look best, or of what's in sight when there's no room.
     * `use` has to copy each of them at once, because the next thing drawn replaces it.
     */
    snap(rooms: (number | undefined)[], width: number, height: number, use: (picture: HTMLCanvasElement, pose: Pose, room?: number) => void) {
      if (!stage || !rooms.length) return
      renderer.setDrawingBufferSize(width, height, 1)
      lens.aspect = width / height
      setAngle(angleOf(lens.aspect), lens)
      growTo(1)
      for (const room of rooms) {
        const pose = room === undefined ? moment.pose! : guide().view(room)
        stand(lens, pose, room === undefined ? tilt : undefined)
        draw(lens)
        use(canvas, pose, room)
      }
      resize(size[0], size[1])
    },

    /** Everything of the house there is to see, in its own style, for the 3D file. */
    model() {
      stage!.dress(main!.look, main!.light)
      return { meshes: stage!.meshes(), light: main!.light }
    },

    /** Draws one frame of a film at a size of its own. Copy it at once, because the next thing drawn replaces it. */
    take(film: Walk, frame: number, width: number, height: number, bare = false) {
      if (!stage) return canvas
      if (canvas.width !== width || canvas.height !== height) renderer.setDrawingBufferSize(width, height, 1)
      lens.aspect = width / height
      const seconds = frame / fps
      const first = poseAt(film, 0)
      if (frame >= opening) {
        growTo(1)
        setAngle(angleOf(lens.aspect), lens)
        stand(lens, poseAt(film, frame - opening))
      } else {
        // The house is seen from the side that the walk starts from, as far as the plan stays easy to recognise.
        const turn = MathUtils.clamp(nearest(first[2] + Math.PI, 0), -0.8, 0.8)
        setAngle(fromAbove, lens)
        rise(MathUtils.clamp((seconds - 0.6) / 1.4, 0, 1), lens, turn)
        if (seconds > 2) descent(lens.position.clone(), first, usualTilt, lens)((seconds - 2) / (opening / fps - 2))
      }
      stage.inside.visible = !bare
      draw(lens)
      stage.inside.visible = true
      return canvas
    },

    resize,
  }
}
