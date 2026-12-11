import { Prisma, PrismaClient } from '@prisma/client'
import { assertQaDatabaseIdentity } from '../apps/api/src/config/qa-safety.js'

const db = new PrismaClient()
try {
  await db.$connect()
  await assertQaDatabaseIdentity(db)
  const models = Prisma.dmmf.datamodel.models.map(model => model.name)
  const counts: Record<string, number> = {}
  for (let index = 0; index < models.length; index += 8) {
    const batch = models.slice(index, index + 8)
    const values = await Promise.all(batch.map(async model => {
      const delegateName = model[0].toLowerCase() + model.slice(1)
      const delegate = (db as unknown as Record<string, { count: () => Promise<number> }>)[delegateName]
      if (!delegate?.count) throw new Error(`No count delegate found for Prisma model ${model}.`)
      return [model, await delegate.count()] as const
    }))
    for (const [model, count] of values) counts[model] = count
  }
  const identity = await db.$queryRaw<Array<{ database: string; username: string }>>`SELECT current_database() AS database, current_user AS username`
  process.stdout.write(JSON.stringify({ environment: process.env.QA_ENVIRONMENT, runId: process.env.QA_TEST_RUN_ID ?? null, database: identity[0], counts }, null, 2) + '\n')
} finally {
  await db.$disconnect()
}
