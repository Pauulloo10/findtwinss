import { readdir, readFile } from 'node:fs/promises'
import type { Pool } from 'pg'

const directory = new URL('../migrations/', import.meta.url)

export async function applyMigrations(database: Pool) {
  const files = (await readdir(directory))
    .filter((filename) => filename.endsWith('.sql'))
    .sort()
  const client = await database.connect()

  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(691342178)')
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `)
    const applied = await client.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations',
    )
    const completed = new Set(applied.rows.map(({ filename }) => filename))

    for (const filename of files) {
      if (completed.has(filename)) continue
      await client.query(await readFile(new URL(filename, directory), 'utf8'))
      await client.query(
        'INSERT INTO schema_migrations (filename) VALUES ($1)',
        [filename],
      )
    }

    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
