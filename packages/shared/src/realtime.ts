export type RealtimeEventType =
  | 'reservation.confirmed'
  | 'reservation.cancelled'
  | 'hold.created'
  | 'inventory.updated'
  | 'attendance.updated'
  | 'eligibility.updated'
  | 'booking.window.updated'
  | 'waitlist.updated'
  | 'room.change.completed'
  | 'room.swap.completed'
  | 'pass.revoked'
  | 'checkin.completed'
  | 'checkout.completed'
  | 'key.custody.updated'
  | 'maintenance.created'
  | 'maintenance.updated'
  | 'announcement.published'
  | 'notification.created'
  | 'feedback.submitted'

/** Minimal invalidation signal; clients must fetch authoritative API state. */
export interface RealtimeEvent {
  id: string
  type: RealtimeEventType
  eventId: string
  phaseId: string | null
  hostelId: string | null
  occurredAt: string
}

export interface RealtimeStatus {
  state: 'connecting' | 'live' | 'reconnecting' | 'offline'
  lastSyncedAt: string | null
}
