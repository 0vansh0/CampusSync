import type { Prisma, PrismaClient } from '@prisma/client'
import type { Db } from '../inventory/core.js'
import { problem } from './model.js'

export const accommodationCategories = ['MEN', 'WOMEN'] as const
export type AccommodationCategory = typeof accommodationCategories[number]
export const normalizeAccommodationCategory = (value: string | null | undefined): AccommodationCategory | null => {
  const normalized = value?.trim().toUpperCase()
  return normalized === 'MEN' || normalized === 'WOMEN' ? normalized : null
}

export function requireAccommodationCategory(value: string | null | undefined): AccommodationCategory {
  const normalized = normalizeAccommodationCategory(value)
  if (!normalized) throw problem('Your accommodation category is missing or unverified. Contact accommodation administration before booking.', 403)
  return normalized
}

/** The single authoritative category check used by bed-facing server operations. */
export async function assertHostelAccommodationCategory(
  db: Db | PrismaClient | Prisma.TransactionClient,
  hostelId: string,
  studentCategory: string | null | undefined,
) {
  const expected = requireAccommodationCategory(studentCategory)
  // Serialize consequential booking paths with administrative hostel reclassification.
  await db.$queryRaw`SELECT id FROM "Hostel" WHERE id=${hostelId} FOR SHARE`
  const hostel = await db.hostel.findUnique({ where: { id: hostelId }, select: { id: true, audience: true } })
  const actual = normalizeAccommodationCategory(hostel?.audience)
  if (!actual) throw problem('This hostel has no verified accommodation category and is unavailable for student allocation.', 409)
  if (actual !== expected) throw problem('This hostel is not eligible for your verified accommodation category.', 403)
  return { expected, actual }
}

export async function assertBedAccommodationCategory(
  db: Db | PrismaClient | Prisma.TransactionClient,
  bedId: string,
  studentCategory: string | null | undefined,
) {
  const bed = await db.bed.findUnique({ where: { id: bedId }, select: { room: { select: { floor: { select: { hostelId: true } } } } } })
  if (!bed) throw problem('Bed not found.', 404)
  return assertHostelAccommodationCategory(db, bed.room.floor.hostelId, studentCategory)
}
