import { PrismaClient } from '@prisma/client'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../apps/api/src/config/qa-safety.js'
assertQaEnvironment()
const db = new PrismaClient()
try {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  const [identity] = await db.$queryRaw<Array<{ database: string; username: string; migrations_table: string | null }>>`SELECT current_database() AS database,current_user AS username,to_regclass('public._prisma_migrations')::text AS migrations_table`
  let migrationCount: bigint | 'not yet migrated' = 'not yet migrated'
  if (identity.migrations_table) {
    const [migration] = await db.$queryRaw<Array<{ count: bigint }>>`SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
    migrationCount = migration.count
  }
  console.log(`Verified isolated database identity; applied migrations: ${migrationCount}; database: ${identity.database}; role: ${identity.username}.`)
} finally { await db.$disconnect() }
