import { PrismaClient, type Role } from '@prisma/client'
import supertest from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../apps/api/src/app'
import { readConfig } from '../apps/api/src/config/env'
import { assertQaDatabaseIdentity, assertQaEnvironment } from '../apps/api/src/config/qa-safety'

assertQaEnvironment()
const config = readConfig()
const db = new PrismaClient()
const api = supertest(createApp(db, { ...config, NODE_ENV: 'test' }))
const authHeaders = { Origin: config.APP_ORIGIN, 'X-Campus-Request': '1' }
const password = process.env.DEMO_PASSWORD
if (!password) throw new Error('Set DEMO_PASSWORD and seed the development database before running these tests.')

function signIn(email: string) {
  return api.post('/api/auth/login').set(authHeaders).send({ email: email + '@campussync.example', password })
}

beforeAll(async () => { await db.$connect(); await assertQaDatabaseIdentity(db) }, 10_000)
afterAll(() => db.$disconnect())

describe('authentication and role enforcement', () => {
  it('rejects missing credentials, invalid credentials, malformed input and unsafe origins', async () => {
    await api.get('/api/admin/dashboard').expect(401)
    await signIn('missing-account').expect(401)
    await api.post('/api/auth/login').set(authHeaders).send({ role: 'ADMIN' }).expect(400)
    await api.post('/api/auth/login').set({ ...authHeaders, Origin: 'https://untrusted.example' }).expect(403)
    await api.post('/api/auth/refresh').set('Origin', config.APP_ORIGIN).expect(403)
  })

  const accounts = [['student0001', 'STUDENT'], ['student0003', 'STUDENT'], ['admin01', 'ADMIN'], ['staff01', 'STAFF']] as const
  it.each(accounts)('signs in %s, restores the session and enforces %s permissions', async (email, role) => {
    const login = await signIn(email).expect(200)
    expect(login.body.user.role).toBe(role)
    expect(login.body.user).not.toHaveProperty('passwordHash')
    expect(login.headers['set-cookie'][0]).toMatch(/HttpOnly.*SameSite=Strict/i)
    const cookie = login.headers['set-cookie'][0].split(';')[0]
    let activeCookie = cookie
    try {
      const refreshed = await api.post('/api/auth/refresh').set(authHeaders).set('Cookie', cookie).expect(200)
      activeCookie = refreshed.headers['set-cookie'][0].split(';')[0]
      expect(activeCookie).not.toBe(cookie)
      await api.post('/api/auth/refresh').set(authHeaders).set('Cookie', cookie).expect(401)
      const bearer = 'Bearer ' + refreshed.body.accessToken
      const dashboard = await api.get('/api/' + role.toLowerCase() + '/dashboard').set('Authorization', bearer).expect(200)
      const values = Object.fromEntries(dashboard.body.metrics.map(({ label, value }: { label: string; value: number }) => [label, value]))
      if (role === 'ADMIN') {
        expect(values.Students).toBe(await db.studentProfile.count())
        expect(values.Rooms).toBe(await db.room.count())
        expect(values.Beds).toBe(await db.bed.count())
        for (const overview of ['hostels', 'students', 'immersions']) {
          await api.get('/api/admin/' + overview).set('Authorization', bearer).expect(200)
        }
        expect(await db.auditLog.count({ where: { actorId: login.body.user.id, action: 'ADMIN_VIEW_STUDENTS' } })).toBeGreaterThan(0)
      }
      if (role === 'STUDENT') {
        expect(values['Campus hostels']).toBe(await db.hostel.count({ where: { institute: { code: 'DEMO-IITP' } } }))
        expect(Array.isArray(dashboard.body.events)).toBe(true)
      }
      if (role === 'STAFF') {
        expect(dashboard.body.hostel.name).toBe('CV Raman Hostel')
        expect(values.Beds).toBe(await db.bed.count({ where: { room: { floor: { hostelId: 'demo-raman' } } } }))
      }
      await api.get('/api/profile').set('Authorization', bearer).expect(200)
      for (const other of (['ADMIN', 'STAFF', 'STUDENT'] as Role[]).filter(other => other !== role)) {
        await api.get('/api/' + other.toLowerCase() + '/dashboard').set('Authorization', bearer).expect(403)
      }
      await api.post('/api/auth/logout').set({ ...authHeaders, Origin: 'https://untrusted.example' }).set('Cookie', activeCookie).expect(403)
      await api.post('/api/auth/logout').set(authHeaders).set('Cookie', activeCookie).expect(204)
      await api.get('/api/profile').set('Authorization', bearer).expect(401)
      await api.post('/api/auth/refresh').set(authHeaders).set('Cookie', activeCookie).expect(401)
    } finally {
      await api.post('/api/auth/logout').set(authHeaders).set('Cookie', activeCookie)
    }
  })

  it('allows demo role sign-in in development and mounts virtual time only for development configuration', async () => {
    const development = supertest(createApp(db, { ...config, NODE_ENV: 'development' }))
    let adminToken = ''
    for (const [email, role] of accounts) {
      const login = await development.post('/api/auth/login').set(authHeaders)
        .send({ email: email + '@campussync.example', password }).expect(200)
      expect(login.body.user.role).toBe(role)
      if (role === 'ADMIN') {
        adminToken = 'Bearer ' + login.body.accessToken
        await development.get('/api/immersion/admin/demo-clock').set('Authorization', adminToken).expect(200)
        await api.get('/api/immersion/admin/demo-clock').set('Authorization', adminToken).expect(404)
      }
      const cookie = login.headers['set-cookie'][0].split(';')[0]
      await development.post('/api/auth/logout').set(authHeaders).set('Cookie', cookie).expect(204)
    }
  })

  it('disables demo identities in production', async () => {
    const production = supertest(createApp(db, { ...config, NODE_ENV: 'production', APP_ORIGIN: 'https://campussync.example' }))
    await production.post('/api/auth/login')
      .set({ ...authHeaders, Origin: 'https://campussync.example' })
      .send({ email: 'admin01@campussync.example', password }).expect(401)
  })

  it('enforces the login rate limit', async () => {
    const limited = supertest(createApp(db, { ...config, NODE_ENV: 'test' }))
    for (let index = 0; index < 20; index++) {
      await limited.post('/api/auth/login').set(authHeaders).send({}).expect(400)
    }
    await limited.post('/api/auth/login').set(authHeaders).send({}).expect(429)
  })

  it('verifies the seeded inventory', async () => {
    const [hostels, students, admins, staff, rooms] = await db.$transaction([
      db.hostel.count({ where: { isDemo: true, institute: { code: 'DEMO-IITP' } } }),
      db.studentProfile.count({ where: { user: { isDemo: true } } }),
      db.user.count({ where: { role: 'ADMIN', isDemo: true } }),
      db.user.count({ where: { role: 'STAFF', isDemo: true } }),
      db.room.findMany({ where: { floor: { hostel: { institute: { code: 'DEMO-IITP' } } } }, select: { number: true, capacity: true, _count: { select: { beds: true } } } }),
    ])
    // Integration suites can leave legitimate history-linked test rooms in
    // the shared synthetic institute. Count only canonical seed room IDs here.
    const seededRooms = rooms.filter(room => /^\d-\d{3}$/.test(room.number))
    const roomsPerFloor = Number(process.env.DEMO_ROOMS_PER_FLOOR ?? 40)
    expect([hostels, admins, staff, seededRooms.length]).toEqual([3, 2, 5, roomsPerFloor * 15])
    expect(students).toBeGreaterThanOrEqual(Number(process.env.DEMO_STUDENTS ?? 1000))
    expect(seededRooms.filter(room => room.capacity !== room._count.beds)).toEqual([])
    expect(seededRooms.reduce((total, room) => total + room._count.beds, 0)).toBe(15 * (2 * Math.ceil(roomsPerFloor / 2) + 3 * Math.floor(roomsPerFloor / 2)))
  })
})
