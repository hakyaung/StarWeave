import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const migrations = new URL('../../supabase/migrations/', import.meta.url)

// PostgreSQL inside this process, for PCs and tests, so they run the same SQL as Supabase.
// `directory` is a folder, or memory:// to keep nothing.
export async function open(directory) {
  if (!directory.includes('://')) mkdirSync(directory, { recursive: true })
  const db = await PGlite.create(directory)
  for (const file of readdirSync(migrations).sort())
    await db.exec(readFileSync(new URL(file, migrations), 'utf8'))
  return db
}
