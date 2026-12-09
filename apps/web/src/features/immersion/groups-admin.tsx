import { Link } from 'react-router-dom'
import { Heading, PageTable, Phase, params, time } from './common'

type BedPlacement = { label: string; room: { number: string; floor: { label: string; hostel: { id: string; name: string } } } }
type AdminGroup = {
  id: string; eventId: string; name: string; targetSize: number; category: string; status: string; lastActivityAt: string;
  event: { name: string }; leader: { registrationNo: string; user: { name: string } };
  members: Array<{ student: { registrationNo: string; user: { name: string } } }>;
  proposals: Array<{ version: number; status: string; consents: Array<{ decision: string }> }>;
  bookings: Array<{ status: string; reference: string | null; bed: BedPlacement }>;
}
type StaffGroup = { id: string; name: string; category: string; status: string; event: { name: string; startsAt: string; timezone: string };
  members: Array<{ student: { registrationNo: string; user: { name: string } } }>;
  bookings: Array<{ status: string; bed: BedPlacement }> }

export function AdminGroups() {
  return <>
    <Heading title="Roommate groups" detail="Review group readiness, consent and linked individual booking claims." back="/admin/immersions" />
    <PageTable<AdminGroup> path={'/admin/groups' + params({ limit: 25 })} keyFor={item => item.id}
      columns={['Group','Immersion','Leader','Members','Latest proposal','Claims','Activity']}
      cells={item => [<span className="font-semibold">{item.name}<span className="block text-xs font-normal text-slate-600">{item.category} · target {item.targetSize}</span></span>,
        <Link className="font-medium text-blue-700 hover:underline" to={'/admin/immersions/' + item.eventId}>{item.event.name}</Link>,
        <span>{item.leader.user.name}<span className="block text-xs text-slate-600">{item.leader.registrationNo}</span></span>,
        <span>{item.members.length} accepted</span>,
        <span>{item.proposals[0] ? `v${item.proposals[0].version} · ${item.proposals[0].status.replaceAll('_',' ').toLowerCase()} · ${item.proposals[0].consents.filter(c => c.decision === 'APPROVED').length} approvals` : 'No proposal'},</span>,
        <span>{item.bookings.filter(b => ['HOLD','CONFIRMED'].includes(b.status)).length} active</span>, time(item.lastActivityAt)]}
      empty="There are no roommate groups yet." />
  </>
}

export function StaffGroups() {
  return <>
    <Heading title="Assigned hostel group arrivals" detail="Groups are shown only when an active group booking includes a bed in your assigned hostel." />
    <PageTable<StaffGroup> path={'/staff/groups' + params({ limit: 25 })} keyFor={item => item.id}
      columns={['Immersion','Group','Members','Assigned beds','Status']}
      cells={item => [<span>{item.event.name}<span className="block text-xs text-slate-600">{time(item.event.startsAt,item.event.timezone)}</span></span>,
        <span className="font-semibold">{item.name}<span className="block text-xs font-normal text-slate-600">{item.category}</span></span>,
        <span>{item.members.map(member => member.student.user.name + ' · ' + member.student.registrationNo).join(', ')}</span>,
        <span>{item.bookings.map(booking => `${booking.bed.room.floor.hostel.name} · ${booking.bed.room.floor.label} · ${booking.bed.room.number} · ${booking.bed.label} (${booking.status})`).join('; ')}</span>,
        <Phase value={item.status} />]}
      empty="No group bookings are currently assigned to your hostel." />
  </>
}
