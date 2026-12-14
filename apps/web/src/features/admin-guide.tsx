import { Link } from 'react-router-dom'
import { ArrowUpRight, BookOpenCheck } from 'lucide-react'

const sections = [
  { title: 'Immersions and phases', detail: 'Create or publish immersion windows, check cohort eligibility rules, and review phase dates before opening booking.', to: '/admin/immersions', action: 'Manage immersions' },
  { title: 'Hostels and inventory', detail: 'Review hostel, room, and bed records. Confirm released inventory and room readiness against the current operational plan.', to: '/admin/hostels', action: 'Open hostels' },
  { title: 'Bookings and arrivals', detail: 'Review confirmed reservations and expected arrivals. A reservation is not evidence of physical check-in.', to: '/admin/immersions/bookings', action: 'Review bookings' },
  { title: 'Turnover and support', detail: 'Track room turnover and support work through their existing workflows. Resolve operational exceptions in the source workflow.', to: '/admin/operations', action: 'Open operations' },
]

export default function AdminGuidePage() {
  return <div className="space-y-6">
    <header className="flex items-center gap-3">
      <span className="grid size-11 place-items-center rounded-2xl bg-indigo-50 text-indigo-700"><BookOpenCheck size={20} aria-hidden="true" /></span>
      <div><p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">Administrator guide</p><h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Operational playbook</h1><p className="mt-1 text-sm text-slate-600">Quick links to the workflows that hold the authoritative records.</p></div>
    </header>
    <div className="grid gap-4 md:grid-cols-2">
      {sections.map(section => <article key={section.to} className="rounded-3xl border border-white bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight">{section.title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{section.detail}</p>
        <Link to={section.to} className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800">{section.action}<ArrowUpRight size={16} aria-hidden="true" /></Link>
      </article>)}
    </div>
  </div>
}
