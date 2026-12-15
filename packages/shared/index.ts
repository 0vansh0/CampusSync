export type Role = 'STUDENT' | 'ADMIN' | 'STAFF'

export interface Identity {
  id: string
  name: string
  email: string
  role: Role
  isDemo: boolean
  instituteId: string | null
}

export interface Session {
  user: Identity
  accessToken: string
}

export interface Metric {
  label: string
  value: number
}

export interface EventSummary {
  id: string
  name: string
  location: string
  startsAt: string
  endsAt: string
  isDemo: boolean
}

export interface HostelSummary {
  id: string
  name: string
  audience: string
  blocks: number
  floors: number
  rooms: number
  beds: number
  isDemo: boolean
}

export interface Dashboard {
  metrics: Metric[]
  events?: EventSummary[]
  hostel?: HostelSummary | null
}

export interface Profile extends Identity {
  student?: {
    registrationNo: string
    verification: string
    academicStatus: string
    specializationCode: string | null
    accommodationCategory: string
    semester: { name: string; ordinal: number } | null
    batch: { name: string; cohort: { name: string } | null; programme: { name: string; code?: string; institute: { name: string } } }
  } | null
  staff?: { title: string; hostel: { name: string } | null } | null
}

export interface StudentList {
  total: number
  students: Array<{ registrationNo: string; user: { name: string; email: string; isDemo: boolean }; batch: { name: string; programme: { name: string } } }>
}
export * from './src/realtime.js'
