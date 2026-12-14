import type { Project } from '../engine/model.ts'

export interface Recent {
  id: string
  name: string
  at: number
  index: number
  count: number
}
const database = 'av-annotator'
const storedImage = 'image-in-indexeddb'
// Each page ID identifies an immutable background within its project.
// Crop and rotation assign new IDs, and a duplicate owns its own copies.
const imageRange = (id: string) => IDBKeyRange.bound([id], [id, []])
let opening: Promise<IDBDatabase> | null = null
function db() {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(database, 2)
    req.onupgradeneeded = () => {
      for (const name of ['projects', 'recent', 'session', 'images']) {
        if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name)
      }
    }
    req.onsuccess = () => {
      const database = req.result
      database.onversionchange = () => {
        database.close()
        opening = null
      }
      resolve(database)
    }
    req.onerror = () => reject(req.error)
  }))
}
function result<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}
function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = tx.onerror = () => reject(tx.error)
  })
}
export async function recent(): Promise<Recent[]> {
  const d = await db()
  const records: Recent[] = await result(d.transaction('recent').objectStore('recent').getAll())
  return records.sort((a, b) => b.at - a.at)
}
export async function loadProject(id: string): Promise<Project | undefined> {
  const d = await db()
  const tx = d.transaction(['projects', 'images'])
  const [doc, keys, images] = await Promise.all([
    result<Project | undefined>(tx.objectStore('projects').get(id)),
    result(tx.objectStore('images').getAllKeys(imageRange(id))),
    result<string[]>(tx.objectStore('images').getAll(imageRange(id))),
  ])
  if (!doc) return
  const byPage = new Map(keys.map((key, i) => [(key as string[])[1], images[i]]))
  for (const page of doc.pages) {
    if (page.src !== storedImage) continue
    const src = byPage.get(page.id)
    if (!src) throw new Error('A saved page is missing its background image.')
    page.src = src
  }
  return doc
}
export async function lastSession(): Promise<{ doc: Project; index: number } | null> {
  const d = await db()
  const s = await result(d.transaction('session').objectStore('session').get('last'))
  if (!s) return null
  const doc = await loadProject(s.id)
  return doc ? { doc, index: Math.min(doc.pages.length - 1, Math.max(0, s.index)) } : null
}
export async function saveProject(doc: Project, index: number) {
  const d = await db()
  const tx = d.transaction(['session', 'projects', 'recent', 'images'], 'readwrite')
  const saved = done(tx)
  // Store imported images just once instead of serializing every pixel of
  // every page after each stroke. Update the manifest and assets atomically.
  const images = tx.objectStore('images')
  const query = images.getAllKeys(imageRange(doc.id))
  query.onsuccess = () => {
    const previous = new Set(query.result.map((key) => (key as string[])[1]))
    const pages = doc.pages.map((page) => {
      if (!page.src?.startsWith('data:')) return page
      if (!previous.delete(page.id)) images.put(page.src, [doc.id, page.id])
      return { ...page, src: storedImage }
    })
    for (const obsolete of previous) images.delete([doc.id, obsolete])
    tx.objectStore('projects').put({ ...doc, pages }, doc.id)
  }
  tx.objectStore('session').put({ id: doc.id, index }, 'last')
  tx.objectStore('recent').put(
    { id: doc.id, name: doc.name, at: Date.now(), index, count: doc.pages.length },
    doc.id,
  )
  await saved
}
export async function removeProject(id: string) {
  const d = await db()
  const tx = d.transaction(['recent', 'projects', 'images'], 'readwrite')
  tx.objectStore('projects').delete(id)
  tx.objectStore('recent').delete(id)
  tx.objectStore('images').delete(imageRange(id))
  await done(tx)
}
