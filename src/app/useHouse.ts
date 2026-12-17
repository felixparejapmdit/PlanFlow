import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Layout } from '../layout/project.ts'
import { planWalk, usualStops } from '../path/route.ts'
import type { Plan } from '../plan/openPlan.ts'
import { furnish } from '../scene/furniture.ts'
import { buildHouse, toHouse } from '../scene/house.ts'
import { looks } from '../scene/looks.ts'
import type { Paper } from '../scene/stage.ts'
import type { Home, View } from '../scene/view.ts'

/** Remembers the last answer, so that going back and forth between the steps doesn't build the same house again. */
function remember<From extends unknown[], Answer>(work: (...from: From) => Answer) {
  let last: { from: From; answer: Answer } | undefined
  return (...from: From) => {
    if (!last || from.some((one, i) => one !== last!.from[i])) last = { from, answer: work(...from) }
    return last.answer
  }
}

const homeOf = remember((rooms: Layout['rooms'], openings: Layout['openings'], scale: Layout['scale']): Home => {
  const house = buildHouse({ rooms, openings, scale })
  return { house, furniture: furnish(house) }
})
const stopsOf = remember(({ house, furniture }: Home, walk: Layout['walk']) =>
  walk ? walk.map(({ room, at }) => ({ room, at: at && toHouse(house, at) })) : usualStops(house, furniture),
)
const walkOf = remember(({ house, furniture }: Home, stops: ReturnType<typeof usualStops>) => planWalk(house, furniture, stops))

let opening: Promise<View | null> | undefined // one for as long as the page is open

/** The house of the open plan in 3D, once a step needs it. `view` is null where the browser can't show 3D. */
export function useHouse(layout: Layout | undefined, plan: Plan | undefined, wanted: boolean) {
  const [view, setView] = useState<View | null>()
  const [paper, setPaper] = useState<Paper>()
  const home = wanted && layout?.rooms.length ? homeOf(layout.rooms, layout.openings, layout.scale) : undefined
  const stops = home && stopsOf(home, layout!.walk)
  const walk = home && walkOf(home, stops!)

  useEffect(() => {
    if (!home) return
    opening ??= import('../scene/view.ts').then(({ createView }) => createView()).catch(() => null)
    opening.then(setView)
  }, [home !== undefined])
  useEffect(() => {
    if (!plan) return
    const image = new Image()
    image.src = plan.url
    setPaper({ image, width: plan.width, height: plan.height })
  }, [plan])
  useEffect(() => {
    if (view && home && paper) view.show(home, looks[0], paper).catch(() => {}) // the plan was closed meanwhile
  }, [view, home, paper])
  useEffect(() => {
    if (view && walk) view.setWalk(walk)
  }, [view, walk])

  return { view, home, stops, walk, paper }
}

export const useMoment = (view: View) => useSyncExternalStore(view.subscribe, view.moment)
