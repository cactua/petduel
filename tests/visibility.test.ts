import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import * as schema from '../layers/core/server/db/schema'
import { ownerActive, ownerActiveSql } from '../layers/core/server/utils/visibility'

// Database in memoria con le tabelle vere: i pet di un account sospeso non devono comparire in pubblico

const client = new PGlite()
const db = drizzle(client, { schema })
const { pets, users } = schema

beforeAll(async () => {
  await client.exec(schema.CREATE_TABLES_SQL)
  await db.insert(users).values([
    { id: 1, email: 'a@example.com', username: 'attivo', passwordHash: 'x' },
    { id: 2, email: 'b@example.com', username: 'sospeso', passwordHash: 'x', bannedAt: new Date() },
  ])
  await db.insert(pets).values([
    { ownerId: 1, name: 'Fido', species: 'cani' },
    { ownerId: 2, name: 'Rex', species: 'cani' },
  ])
})

describe('pet dei profili sospesi', () => {
  it('spariscono nelle query Drizzle', async () => {
    const rows = await db.select({ name: pets.name }).from(pets).where(ownerActive)
    expect(rows.map(r => r.name)).toEqual(['Fido'])
  })

  it('spariscono nelle query scritte a mano con l\'alias p', async () => {
    const { rows } = await db.execute<{ name: string }>(sql`select p.name from pets p where ${ownerActiveSql(sql`p.owner_id`)}`)
    expect(rows.map(r => r.name)).toEqual(['Fido'])
  })

  it('tornano visibili quando la sospensione viene tolta', async () => {
    await db.update(users).set({ bannedAt: null }).where(sql`${users.id} = 2`)
    const rows = await db.select({ name: pets.name }).from(pets).where(ownerActive).orderBy(pets.name)
    expect(rows.map(r => r.name)).toEqual(['Fido', 'Rex'])
  })
})
