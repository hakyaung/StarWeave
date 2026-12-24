import { attachDatabasePool } from '@vercel/functions/db-connections'
import { createApi } from '../services/api/app.mjs'
import { connect } from '../services/api/database.mjs'

// The API on Vercel. vercel.json sends every /api path here.
const { env } = process
const { pool, query } = connect(env.DATABASE_URL || env.POSTGRES_URL)
attachDatabasePool(pool)
// Vercel replaces X-Forwarded-For with the address it was called from, which counts as one proxy.
const api = createApi({ query, env, secure: true, proxies: 1 })
export default { fetch: (request) => api(request) }
