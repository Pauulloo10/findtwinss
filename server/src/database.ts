import { Pool } from 'pg'

export function connectDatabase() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString)
    throw new Error('La variable DATABASE_URL doit être définie.')

  const database = new Pool({
    connectionString,
    connectionTimeoutMillis: 2_000,
    query_timeout: 2_000,
  })
  database.on('error', (error) => {
    console.error('Connexion PostgreSQL interrompue :', error.message)
  })
  return database
}
