import { connectDatabase } from './database.js'
import { applyMigrations } from './migrations.js'

const database = connectDatabase()
try {
  await applyMigrations(database)
} finally {
  await database.end()
}
