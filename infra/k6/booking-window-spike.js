import http from 'k6/http'
import { check } from 'k6'
import { SharedArray } from 'k6/data'
import { Counter, Rate } from 'k6/metrics'

const students = new SharedArray('synthetic student access tokens', () => {
  const tokens = JSON.parse(open(__ENV.STUDENT_TOKENS_FILE))
  if (!Array.isArray(tokens) || tokens.some(item => typeof item?.token !== 'string' || item.token.length < 20 || typeof item.userId !== 'string')) {
    throw new Error('STUDENT_TOKENS_FILE must contain synthetic {"userId":"...","token":"..."} records.')
  }
  return tokens
})

const bookingComplete = new Rate('booking_journey_complete')
const arrivalSlotComplete = new Rate('arrival_slot_saved')
const expectedConflicts = new Counter('expected_bed_claim_conflicts')

const baseUrl = (__ENV.BASE_URL || '').replace(/\/$/, '')
const phaseId = __ENV.PHASE_ID || ''
const vus = Number(__ENV.VUS || 1000)
const duration = __ENV.MAX_DURATION || '5m'

export const options = {
  scenarios: {
    booking_window_open: {
      executor: 'per-vu-iterations',
      vus,
      iterations: 1,
      maxDuration: duration,
      gracefulStop: '30s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<400'],
    http_req_failed: ['rate<0.01'],
    booking_journey_complete: ['rate>0.99'],
    arrival_slot_saved: ['rate>0.99'],
  },
  // Contended beds may legitimately return 409; classify these separately.
  // 429, 5xx, auth failures and timeouts remain failed HTTP requests.
}

http.setResponseCallback(http.expectedStatuses(200, 201, 204, 409))

function headers(token) {
  return {
    Authorization: `Bearer ${token}`,
    Origin: baseUrl,
    'Content-Type': 'application/json',
    'X-Campus-Request': '1',
  }
}

export function setup() {
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(baseUrl) || !phaseId || !Number.isInteger(vus) || vus < 1) {
    throw new Error('Set a loopback BASE_URL, synthetic PHASE_ID and a positive integer VUS.')
  }
  if (students.length < vus) {
    throw new Error(`Need one unique synthetic token per VU: configured ${vus}, supplied ${students.length}.`)
  }
  if (new Set(students.slice(0, vus).map(item => item.userId)).size !== vus) {
    throw new Error('The first VUS entries in STUDENT_TOKENS_FILE must contain unique synthetic student identities.')
  }
  return { vus }
}

export default function () {
  const student = students[__VU - 1]
  const requestHeaders = headers(student.token)
  const availability = http.get(`${baseUrl}/api/immersion/student/phases/${encodeURIComponent(phaseId)}/availability?page=1&limit=100`, {
    headers: requestHeaders,
    tags: { journey: 'released_inventory' },
  })
  if (!check(availability, { 'released hostel/room inventory returned': response => response.status === 200 })) {
    bookingComplete.add(false)
    arrivalSlotComplete.add(false)
    return
  }

  let data
  try { data = availability.json() } catch { data = null }
  const beds = data?.items?.filter(item => item.bedId) ?? []
  if (!beds.length) {
    bookingComplete.add(false)
    arrivalSlotComplete.add(false)
    return
  }

  // Different VUs begin at different beds; on a concurrent collision, try the
  // next authoritative item from the same availability snapshot.
  let hold = null
  const offset = (__VU - 1) % beds.length
  const candidateCount = Math.min(beds.length, 30)
  for (let attempt = 0; attempt < candidateCount; attempt++) {
    const bed = beds[(offset + attempt) % beds.length]
    const idempotencyKey = `00000000-0000-4000-8000-${String(__VU).padStart(12, '0')}`
    const response = http.post(`${baseUrl}/api/immersion/student/phases/${encodeURIComponent(phaseId)}/bookings/hold`, JSON.stringify({ bedId: bed.bedId, idempotencyKey }), {
      headers: requestHeaders,
      tags: { journey: 'individual_bed_hold' },
    })
    if (response.status === 409) {
      expectedConflicts.add(1)
      continue
    }
    if (!check(response, { 'individual bed hold created': result => result.status === 201 })) continue
    try { hold = response.json() } catch { hold = null }
    if (hold?.bookingId) break
  }

  if (!hold?.bookingId) {
    bookingComplete.add(false)
    arrivalSlotComplete.add(false)
    return
  }

  const confirmation = http.post(`${baseUrl}/api/immersion/student/phases/${encodeURIComponent(phaseId)}/bookings/confirm`, JSON.stringify({ bookingId: hold.bookingId, acknowledged: true }), {
    headers: requestHeaders,
    tags: { journey: 'booking_confirmation' },
  })
  if (!check(confirmation, { 'individual booking confirmed': response => response.status === 200 })) {
    bookingComplete.add(false)
    arrivalSlotComplete.add(false)
    return
  }
  bookingComplete.add(true)

  const slotList = http.get(`${baseUrl}/api/immersion/student/bookings/${encodeURIComponent(hold.bookingId)}/arrival-slots`, {
    headers: requestHeaders,
    tags: { journey: 'arrival_slot_discovery' },
  })
  if (!check(slotList, { 'arrival slots returned': response => response.status === 200 })) {
    arrivalSlotComplete.add(false)
    return
  }
  let slots
  try { slots = slotList.json()?.slots ?? [] } catch { slots = [] }
  const slot = slots.find(item => item.remaining > 0)
  if (!slot) {
    arrivalSlotComplete.add(false)
    return
  }
  const reservation = http.post(`${baseUrl}/api/immersion/student/bookings/${encodeURIComponent(hold.bookingId)}/arrival-slot`, JSON.stringify({ slotId: slot.id }), {
    headers: requestHeaders,
    tags: { journey: 'arrival_slot_reservation' },
  })
  arrivalSlotComplete.add(check(reservation, { 'arrival slot reserved': response => response.status === 201 }))
}
