import { useEffect, useState } from 'react'
import { emptyLayout, type Layout, type Project } from '../layout/project.ts'

/** What stays on the device for each plan. Plans saved by an earlier version can lack the newer parts. */
type Saved = Pick<Project, 'id' | 'name' | 'picture'> & Partial<Layout> & { changed: number }
export type Loaded = Pick<Project, 'id' | 'name' | 'picture' | 'layout'>

/** Opens the device's storage for one action. iPhones can drop a connection that stays open in the background. */
async function inStorage<Answer>(mode: IDBTransactionMode, act: (projects: IDBObjectStore) => IDBRequest<Answer>) {
  const storage = await new Promise<IDBDatabase>((done, failed) => {
    const opening = indexedDB.open('planflow', 1)
    opening.onupgradeneeded = () => opening.result.createObjectStore('projects', { keyPath: 'id' })
    opening.onsuccess = () => done(opening.result)
    opening.onerror = () => failed(opening.error)
  })
  return new Promise<Answer>((done, failed) => {
    const change = storage.transaction('projects', mode)
    const request = act(change.objectStore('projects'))
    change.oncomplete = () => done(request.result)
    change.onabort = () => failed(change.error) // a full device ends up here
    change.commit() // without this, Safari loses a change made just before the page closes
  }).finally(() => storage.close()) // any earlier, and Safari doesn't report a failed save
}

/** Every saved plan, the latest change first. */
export async function loadProjects(): Promise<Loaded[]> {
  const saved = await inStorage<Saved[]>('readonly', (projects) => projects.getAll())
  return saved
    .sort((a, b) => b.changed - a.changed)
    .map(({ id, name, picture, changed: _, ...layout }) => ({ id, name, picture, layout: { ...emptyLayout, ...layout } }))
}

const saveProject = ({ id, name, picture, layout }: Project) =>
  inStorage('readwrite', (projects) => projects.put({ id, name, picture, ...layout, changed: Date.now() } satisfies Saved))

/**
 * Saves each plan whenever something on it changes. `unsaved` is true while the device refuses to keep something.
 * shortcut: with one plan open in two tabs the last change wins, merge them if people start working that way.
 */
export function useSaving(projects: Project[], allowed: boolean) {
  const [stored] = useState(() => new Map(projects.map(({ id, layout }) => [id, layout])))
  const [unsaved, setUnsaved] = useState(!allowed)
  const report = (work: Promise<unknown>) => work.then(() => setUnsaved(false), () => setUnsaved(true))

  useEffect(() => {
    const changed = projects.filter(({ id, layout }) => stored.get(id) !== layout)
    if (!allowed || !changed.length) return
    report(Promise.all(changed.map((one) => saveProject(one).then(() => stored.set(one.id, one.layout)))))
  }, [projects])

  return { unsaved, erase: (id: string) => report(inStorage('readwrite', (saved) => saved.delete(id))) }
}
