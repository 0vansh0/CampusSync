import { useState } from "react";

import { useNavigate, useSearchParams } from "react-router-dom";

import { Heading, LinkButton, Nothing, useM3, useSave } from "../common";

import { RoommateDiscovery } from "../roommate-experience";



function DataError({ message, retry }: { message: string; retry: () => void }) {
  return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert"><p>{message}</p><button type="button" onClick={retry} className="mt-2 font-semibold underline">Try again</button></div>
}

type RoommatesSummary = {
  bookings: Array<{ id: string; reference: string | null; startsAt: string; endsAt: string; phaseId: string | null; confirmedOccupancy: number; remainingBeds: number; bed: { label: string; room: { number: string; capacity: number; floor: { label: string; hostel: { name: string }; block: { name: string } | null } } } }>
  sent: Array<{ id: string; type: string; status: string; expiresAt: string; intendedStudent: { user: { name: string } } | null; acceptedBy: { user: { name: string } } | null; room: { number: string; floor: { hostel: { name: string } } } }>
  received: Array<{ id: string; type: string; status: string; expiresAt: string; phaseId: string; room: { number: string; floor: { hostel: { name: string } } }; inviter: { user: { name: string } } }>
}

type RoomInvitationPreview = { invitation: { id: string; phaseId: string; eventName: string; phaseName: string; startsAt: string; endsAt: string; roomId: string; hostel: string; block: string | null; floor: string; roomNumber: string; roomCapacity: number; status: string; expiresAt: string }; availableBeds: Array<{ id: string; label: string }>; sameFloorAlternatives: Array<{ number: string; capacity: number; bedId: string; bedLabel: string; floor: { label: string; block: { name: string } | null; hostel: { name: string } } }> }

export function MyRoommates() {
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const token = search.get('invite')
  const [createdLink, setCreatedLink] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [roll, setRoll] = useState<Record<string, string>>({})
  const save = useSave<{ id: string; token: string; expiresAt: string }>()
  const preview = useM3<RoomInvitationPreview>(token ? '/student/room-invitations/' + encodeURIComponent(token) : undefined)
  const accept = useSave<RoomInvitationPreview>()
  const data = useM3<RoommatesSummary>('/student/roommates')
  const inviteFor = (bookingId: string, type: 'LINK' | 'ROLL_NUMBER', registrationNo?: string) => save.mutate({ path: '/student/bookings/' + bookingId + '/room-invitations', method: 'POST', data: { type, ...(registrationNo ? { registrationNo } : {}) } }, { onSuccess: result => {
    if (type === 'ROLL_NUMBER') setRoll(current => ({ ...current, [bookingId]: '' }))
    else setCreatedLink(window.location.origin + '/student/roommates?invite=' + encodeURIComponent(result.token))
  } })
  return <>
    <Heading title="My roommates" detail="Coordinate with friends while each person books and confirms their own bed." back="/student" actions={<LinkButton to="/student/immersions">Book a room</LinkButton>} />
    <RoommateDiscovery />
    <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="min-w-56 flex-1"><label htmlFor="room-invite-code" className="text-sm font-medium">Join a friend’s room</label><p className="mt-1 text-xs text-slate-500">Paste their secure invitation link or code. You will choose and confirm your own bed.</p><input id="room-invite-code" value={inviteCode} onChange={event => setInviteCode(event.target.value)} placeholder="Invitation link or code" className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" /></div>
      <button type="button" disabled={!inviteCode.trim()} onClick={() => { const value = inviteCode.trim(); const token = value.includes('invite=') ? new URL(value, window.location.origin).searchParams.get('invite') : value; if (token) navigate('/student/roommates?invite=' + encodeURIComponent(token)) }} className="min-h-11 rounded-full bg-slate-900 px-5 text-sm font-medium text-white disabled:opacity-50">Open invitation</button>
    </section>
    {token && <section className="rounded-2xl border border-blue-200 bg-white p-5">
      <h2 className="font-semibold">Room invitation</h2>
      {preview.isPending && <p className="mt-2 text-sm text-slate-600">Checking invitation…</p>}
      {preview.isError && <p role="alert" className="mt-2 text-sm text-red-700">{preview.error.message}</p>}
      {preview.data && <><p className="mt-2 text-sm text-slate-700">{preview.data.invitation.eventName} · {preview.data.invitation.phaseName} · {preview.data.invitation.hostel}{preview.data.invitation.block ? ' · ' + preview.data.invitation.block : ''} · Room {preview.data.invitation.roomNumber}</p>
        <p className="mt-1 text-sm text-slate-600">{preview.data.availableBeds.length} eligible beds currently available. Accepting only opens this room in the normal individual booking flow; it does not reserve a bed.</p>
        {preview.data.sameFloorAlternatives.length > 0 && <p className="mt-1 text-xs text-slate-500">Nearby same-floor alternatives are available if this room fills.</p>}
        <button type="button" disabled={accept.isPending} onClick={() => accept.mutate({ path: '/student/room-invitations/' + encodeURIComponent(token) + '/accept', method: 'POST' }, { onSuccess: result => navigate('/student/immersions/phase/' + result.invitation.phaseId + '?roomId=' + encodeURIComponent(result.invitation.roomId)) })} className="mt-4 min-h-11 rounded-full bg-slate-900 px-5 text-sm font-medium text-white hover:bg-slate-800">{accept.isPending ? 'Opening room…' : 'Accept & view available beds'}</button>
      </>}
    </section>}
    {data.isPending && <p className="py-5 text-sm text-slate-500">Loading roommate coordination…</p>}
    {data.isError && <DataError message={data.error.message} retry={() => void data.refetch()} />}
    {data.data && <>
      <section className="space-y-3"><h2 className="text-lg font-semibold">Your confirmed rooms</h2>
        {data.data.bookings.length ? data.data.bookings.map(booking => <article key={booking.id} className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{booking.bed.room.floor.hostel.name}{booking.bed.room.floor.block ? ' · ' + booking.bed.room.floor.block.name : ''} · {booking.bed.room.floor.label} · Room {booking.bed.room.number}</h3><p className="mt-1 text-sm text-slate-600">Your bed: {booking.bed.label} · {booking.reference ?? 'Confirmed'}</p><p className="mt-1 text-xs text-slate-500">{booking.confirmedOccupancy} of {booking.bed.room.capacity} beds occupied · {booking.remainingBeds} remaining. Share an invitation; your friend must select and confirm their own bed.</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">Confirmed</span></div>
          <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={save.isPending} onClick={() => inviteFor(booking.id, 'LINK')} className="min-h-10 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium hover:bg-slate-50">Create room link</button><form className="flex gap-2" onSubmit={event => { event.preventDefault(); inviteFor(booking.id, 'ROLL_NUMBER', roll[booking.id]) }}><input value={roll[booking.id] ?? ''} onChange={event => setRoll(current => ({ ...current, [booking.id]: event.target.value }))} placeholder="Exact roll number" aria-label="Friend roll number" className="min-h-10 w-44 rounded-xl border border-slate-200 px-3 text-sm" maxLength={40} /><button type="submit" disabled={!roll[booking.id] || save.isPending} className="min-h-10 rounded-full bg-slate-900 px-4 text-sm font-medium text-white disabled:opacity-50">Invite friend</button></form>
          </div>
        </article>) : <Nothing text="Confirm your own bed booking to invite friends to your room." />}
      </section>
      {createdLink && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm"><p className="font-medium text-emerald-900">Secure room invitation created. It expires automatically.</p><div className="mt-2 flex gap-2"><input readOnly aria-label="Room invitation link" value={createdLink} className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-white px-3 py-2" /><button type="button" onClick={() => void navigator.clipboard?.writeText(createdLink)} className="rounded-full border border-emerald-300 px-4 font-medium">Copy</button></div></div>}
      <div className="grid gap-4 lg:grid-cols-2"><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Invitations you sent</h2>{data.data.sent.length ? <ul className="mt-3 space-y-2">{data.data.sent.map(item => <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm"><span>{item.room.floor.hostel.name} · Room {item.room.number} · {item.acceptedBy?.user.name ?? item.intendedStudent?.user.name ?? 'Open invite'} · {item.status.toLowerCase()}</span><button type="button" onClick={() => save.mutate({ path: '/student/room-invitations/' + item.id, method: 'DELETE' })} className="text-xs font-medium text-red-700">Revoke</button></li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No active invitations.</p>}</section><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Invitations received</h2>{data.data.received.length ? <ul className="mt-3 space-y-2">{data.data.received.map(item => <li key={item.id} className="rounded-xl bg-slate-50 p-3 text-sm">{item.inviter.user.name} invited you to {item.room.floor.hostel.name} · Room {item.room.number}. <span className="text-slate-500">{item.status.toLowerCase()}</span></li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No active invitations.</p>}</section></div>
    </>}
  </>
}
