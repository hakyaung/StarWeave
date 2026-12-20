import { useState } from 'react'
import { get, set } from 'idb-keyval'
export type Entry = { id: string; when: number; place: string; note: string; photo?: string }
export function useStored<T>(key: string, init: T) {
  const [value, change] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') ?? init
    } catch {
      return init
    }
  })
  return [
    value,
    (v: T) => {
      try {
        localStorage.setItem(key, JSON.stringify(v))
      } catch {}
      change(v)
    },
  ] as const
}
export const records = async (): Promise<Entry[]> => (await get('journal')) || []
export const writeRecords = (entries: Entry[]) => set('journal', entries)
