import { useEffect, useRef, useState } from "react";

import { Link, useSearchParams } from "react-router-dom";

import { Check, ChevronDown, Copy, Download, QrCode } from "lucide-react";

import { motion, useReducedMotion } from "framer-motion";

import { useQueryClient } from "@tanstack/react-query";

import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";

import { ErrorState } from "@/components/ui/surfaces";

import { authorized, useSession } from "@/services/api";

import { Data, Heading, Nothing, time, useM3, useSave } from "../common";

import { StudentCheckout } from "../checkout";

import { createStudentCalendar } from "../student-calendar";

import { clearOfflinePassOwnerHint, listOfflinePassesForOwner, readOfflinePass, removeOfflinePass, saveOfflinePass, setOfflinePassOwnerHint, OfflinePass } from "@/services/offline-pass-vault";



type StudentBookingRecord = { id: string; bedId: string; reference: string | null; status: string; startsAt: string; endsAt: string; holdExpiresAt: string | null; createdAt: string; phase?: { id: string; name: string } | null; admission?: { checkedInAt: string | null; checkout: { departureAt: string } | null } | null;
  event: { id: string; name: string; timezone: string; instructions: string };
  bed: { label: string; room: { number: string; floor: { label: string; hostel: { id: string; name: string }; block: { name: string } | null } } } }

type PassRecord = { id: string; instituteId?: string; version: number; status: string; issuedAt: string; expiresAt: string | null; qrDataUrl?: string | null; qrSvg?: string | null; requiresReissue?: boolean; reference: string | null }

type ArrivalSlotData = { current: { id: string; slot: { id: string; startsAt: string; endsAt: string; counter?: { name: string; location: string } | null }; arrivalDelay?: { reason: string; estimatedAt: string | null } | null } | null;
  slots: Array<{ id: string; startsAt: string; endsAt: string; remaining: number; counter?: { name: string; location: string } | null }> }

function ArrivalPass({ booking, pastClaims = [] }: { booking: StudentBookingRecord; pastClaims?: StudentBookingRecord[] }) {
  const { t } = useTranslation()
  const user = useSession(state => state.session?.user)
  const passQuery = useM3<PassRecord>('/student/bookings/' + booking.id + '/pass')
  const [pass,setPass] = useState<PassRecord | null>(null)
  const save = useSave<PassRecord>(value => setPass(value))
  const autoIssueAttempted = useRef<string | null>(null)
  const queryClient = useQueryClient()
  const cancelBooking = useSave()
  const slots = useM3<ArrivalSlotData>('/student/bookings/' + booking.id + '/arrival-slots')
  const slotSave = useSave()
  const [slotId,setSlotId] = useState('')
  const [delay,setDelay] = useState('')
  const [estimatedArrival,setEstimatedArrival] = useState('')
  const [copied,setCopied] = useState(false)
  const [calendarError,setCalendarError] = useState('')
  const [pdfPending,setPdfPending] = useState(false)
  const [pdfError,setPdfError] = useState('')
  const [offlinePass,setOfflinePass] = useState<OfflinePass | null>(null)
  const [offlineBusy,setOfflineBusy] = useState(false)
  const [offlineError,setOfflineError] = useState('')
  const [networkOnline,setNetworkOnline] = useState(() => navigator.onLine)
  const reduceMotion = useReducedMotion()
  const root = '/immersion/student/bookings/' + booking.id
  const activePass = pass ?? passQuery.data
  const onlinePass = networkOnline ? activePass : null
  useEffect(() => {
    const onOnline = () => setNetworkOnline(true)
    const onOffline = () => setNetworkOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline) }
  }, [])
  useEffect(() => {
    const current = passQuery.data
    const needsInitialIssue = passQuery.isSuccess && (!current || current.status !== 'ACTIVE')
    if (!networkOnline || booking.status !== 'CONFIRMED' || !needsInitialIssue || current?.requiresReissue || save.isPending || autoIssueAttempted.current === booking.id) return
    autoIssueAttempted.current = booking.id
    save.mutate({ path: '/student/bookings/' + booking.id + '/pass/issue', method: 'POST', data: {} })
  }, [networkOnline, booking.id, booking.status, passQuery.isSuccess, passQuery.data, save.isPending])
  useEffect(() => {
    if (!user) { setOfflinePass(null); return }
    let cancelled = false
    void readOfflinePass(user.id, activePass?.instituteId ?? null, booking.id).then(saved => { if (!cancelled) setOfflinePass(saved) })
      .catch(() => { if (!cancelled) setOfflineError('Saved offline pass could not be checked on this device.') })
    return () => { cancelled = true }
  }, [user?.id, activePass?.instituteId, booking.id])
  useEffect(() => {
    if (!user || !activePass?.instituteId || !offlinePass || !passQuery.data) return
    if (passQuery.data.status !== 'ACTIVE' || passQuery.data.id !== offlinePass.passId || passQuery.data.version !== offlinePass.version) {
      void removeOfflinePass(user.id, activePass.instituteId, booking.id).then(() => setOfflinePass(null))
        .catch(() => setOfflineError('This saved pass may be outdated. Remove it manually before relying on the current pass.'))
    }
  }, [user?.id, activePass?.instituteId, booking.id, offlinePass, passQuery.data?.id, passQuery.data?.version, passQuery.data?.status])
  const hasPass = networkOnline && (activePass?.status === 'ACTIVE' || activePass?.status === 'ISSUED')
  const offlinePassExpired = !!offlinePass && Date.parse(offlinePass.expiresAt) <= Date.now()
  const checkedIn = !!booking.admission?.checkedInAt
  const readiness = (booking.status === 'CONFIRMED' ? 40 : 0) + (slots.data?.current ? 20 : 0) + (hasPass ? 20 : 0) + (checkedIn ? 20 : 0)
  const copyReference = async () => {
    if (!booking.reference || !navigator.clipboard) return
    await navigator.clipboard.writeText(booking.reference)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }
  const download = async () => {
    setPdfError(''); setPdfPending(true)
    try { const blob = await authorized<Blob>(root + '/pass.pdf', { method: 'POST' }, true)
      const href = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = href; a.download = `CampusSync-pass-${booking.reference ?? booking.id}.pdf`; a.click(); window.setTimeout(() => URL.revokeObjectURL(href), 1000)
    } catch (error) { setPdfError(error instanceof Error ? error.message : 'The pass PDF could not be downloaded. Try again.') }
    finally { setPdfPending(false) }
  }
  const downloadCalendar = () => {
    try {
      setCalendarError('')
      const base = `${booking.event.name} · ${booking.phase?.name ?? 'Accommodation'}`
      const events = [
        { id: `${booking.id}-checkin`, title: `${base} · Check-in opens`, description: 'Accommodation check-in opening. Confirm current instructions in CampusSync.', startsAt: booking.startsAt, endsAt: new Date(Date.parse(booking.startsAt) + 30 * 60_000).toISOString() },
        ...(slots.data?.current ? [{ id: `${booking.id}-arrival-${slots.data.current.id}`, title: `${base} · Arrival appointment`, description: `Arrival appointment at ${slots.data.current.slot.counter?.name ?? 'the assigned counter'}.`, startsAt: slots.data.current.slot.startsAt, endsAt: slots.data.current.slot.endsAt }] : []),
        { id: `${booking.id}-checkout`, title: `${base} · Checkout deadline`, description: 'Checkout deadline. Follow current hostel departure instructions.', startsAt: booking.endsAt, endsAt: new Date(Date.parse(booking.endsAt) + 30 * 60_000).toISOString() },
      ]
      const blob = new Blob([createStudentCalendar(events)], { type: 'text/calendar;charset=utf-8' })
      const href = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = href; a.download = `CampusSync-stay-${booking.reference ?? booking.id}.ics`; a.click(); window.setTimeout(() => URL.revokeObjectURL(href), 1000)
    } catch (error) { setCalendarError(error instanceof Error ? error.message : 'Calendar export could not be created.') }
  }
  const saveForOffline = async () => {
    if (!user || !activePass?.instituteId || !activePass.qrDataUrl || activePass.status !== 'ACTIVE' || !activePass.expiresAt) return
    setOfflineBusy(true); setOfflineError('')
    try {
      const saved: OfflinePass = {
        key: `${user.id}:${activePass.instituteId}:${booking.id}`,
        userId: user.id, instituteId: activePass.instituteId, bookingId: booking.id,
        passId: activePass.id, version: activePass.version, status: activePass.status,
        reference: activePass.reference, qrDataUrl: activePass.qrDataUrl,
        hostel: booking.bed.room.floor.hostel.name, room: booking.bed.room.number,
        bed: booking.bed.label, phase: booking.phase?.name ?? booking.event.name,
        startsAt: booking.startsAt, endsAt: booking.endsAt, savedAt: new Date().toISOString(), expiresAt: activePass.expiresAt,
      }
      await saveOfflinePass(saved); setOfflinePassOwnerHint(user.id, activePass.instituteId); setOfflinePass(saved)
    } catch (error) { setOfflineError(error instanceof Error ? error.message : 'Pass could not be saved for offline viewing.') }
    finally { setOfflineBusy(false) }
  }
  const removeSavedPass = async () => {
    const instituteId = activePass?.instituteId ?? offlinePass?.instituteId
    if (!user || !instituteId) return
    setOfflineBusy(true); setOfflineError('')
    try { await removeOfflinePass(user.id, instituteId, booking.id); setOfflinePass(null); clearOfflinePassOwnerHint() }
    catch (error) { setOfflineError(error instanceof Error ? error.message : 'Saved pass could not be removed.') }
    finally { setOfflineBusy(false) }
  }
  const stageItems = [
    { label: 'Bed confirmed', complete: booking.status === 'CONFIRMED' },
    { label: 'Arrival time', complete: !!slots.data?.current },
    { label: 'Gate QR pass', complete: hasPass },
    { label: 'Departure', complete: !!booking.admission?.checkout },
  ]
  const ticks = Array.from({ length: 22 }, (_, index) => {
    const angle = Math.PI - Math.PI * index / 21
    const x = 120 + 88 * Math.cos(angle)
    const y = 112 - 88 * Math.sin(angle)
    return <line key={index} x1={x} y1={y} x2={x} y2={y + 9} stroke={index < Math.round(readiness / 100 * 22) ? '#6366F1' : '#E2E8F0'} strokeWidth="6" strokeLinecap="round" />
  })
  const calendarDate = (value: string) => new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:booking.event.timezone}).format(new Date(value))
  const printDate = (value: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: booking.event.timezone }).format(new Date(value))
  const printWeekdayTime = (value: string) => new Intl.DateTimeFormat('en-IN', { weekday: 'long', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: booking.event.timezone }).format(new Date(value)).replace(/\s?(AM|PM)$/i, match => ` ${match.trim().toLowerCase()}`)
  const printFullDateTime = (value: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: booking.event.timezone }).format(new Date(value)).replace(/\s?(AM|PM)$/i, match => ` ${match.trim().toLowerCase()}`)
  const nightCount = Math.max(0, Math.round((Date.parse(booking.endsAt) - Date.parse(booking.startsAt)) / 86_400_000))
  const nightSegments = Array.from({ length: Math.min(nightCount, 31) })
  const arrivalStart = slots.data?.current?.slot.startsAt
  const arrivalEnd = slots.data?.current?.slot.endsAt
  const printRoom = booking.bed.room.number
  const printBed = booking.bed.label
  const printHostel = `${booking.bed.room.floor.hostel.name}${booking.bed.room.floor.block ? `, Block ${booking.bed.room.floor.block.name}` : ''}`
  const printArrivalText = arrivalStart && arrivalEnd ? `${printFullDateTime(arrivalStart)} to ${new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: booking.event.timezone }).format(new Date(arrivalEnd)).replace(/\s?(AM|PM)$/i, match => ` ${match.trim().toLowerCase()}`)}` : 'Arrival window not selected'
  const checkoutDone = !!booking.admission?.checkout
  const printConfirmation = async () => {
    const printablePass = onlinePass
    if (!printablePass?.qrSvg) return
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    const previous = document.body.dataset.studentPrint
    document.body.dataset.studentPrint = 'confirmation'
    window.addEventListener('afterprint', () => {
      if (previous === undefined) delete document.body.dataset.studentPrint
      else document.body.dataset.studentPrint = previous
    }, { once: true })
    window.print()
  }
  return <motion.div initial={reduceMotion?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduceMotion?0:.28}} className="booking-pass-root mt-5 grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
    <article className="booking-confirmation-print" aria-label="Printable booking confirmation">
      <header className="booking-print-header"><strong>CampusSync</strong><span>Booking <b>{booking.reference ?? 'Reference pending'}</b></span></header>
      <section className="booking-print-intro"><h1>Your bed is confirmed.</h1><p>{booking.event.name}{booking.phase?.name ? `, ${booking.phase.name}` : ''}</p></section>
      <section className="booking-print-room" aria-label="Assigned room and bed">
        <div className="booking-print-room-copy"><p>{booking.bed.room.floor.label}, room</p><strong>{printRoom}</strong><b>{printHostel}</b></div>
        <div className="booking-print-bed"><span>Your bed</span><strong>{printBed}</strong></div>
      </section>
      <section className="booking-print-stay" aria-label="Stay dates">
        <div className="booking-print-date"><strong>{printDate(booking.startsAt)}</strong><span>{printWeekdayTime(booking.startsAt)}</span></div>
        <div className="booking-print-nights"><div aria-label={`${nightCount} nights`} className="booking-print-segments">{nightSegments.map((_, index) => <i key={index} />)}</div><span>{nightCount} nights on campus</span></div>
        <div className="booking-print-date booking-print-date-end"><strong>{printDate(booking.endsAt)}</strong><span>{printWeekdayTime(booking.endsAt)}</span></div>
      </section>
      <section className="booking-print-instructions">
        <div><h2>Report between {arrivalStart ? printWeekdayTime(arrivalStart).replace(/^[^,]+,\s*/, '') : 'your selected arrival time'}{arrivalEnd ? ` and ${new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: booking.event.timezone }).format(new Date(arrivalEnd)).replace(/\s?(AM|PM)$/i, match => ` ${match.trim().toLowerCase()}`)}` : ''}</h2><p>{arrivalStart ? `${printFullDateTime(arrivalStart)} at ${slots.data?.current?.slot.counter?.name ?? 'your assigned hostel desk'}.` : 'Select an arrival reporting time in CampusSync before travelling.'} {slots.data?.current?.slot.counter?.location ?? ''}</p></div>
        <div><h2>Leaving the hostel</h2><p>Checkout is by {printFullDateTime(booking.endsAt)}. Follow the hostel team’s checkout instructions and return any issued keys.</p></div>
      </section>
      <footer className="booking-print-stub">
        <div className="booking-print-qr">{onlinePass?.qrSvg && onlinePass.status === 'ACTIVE' ? <div className="booking-print-qr-svg" role="img" aria-label="Your current gate QR pass" dangerouslySetInnerHTML={{ __html: onlinePass.qrSvg }} /> : <span>{networkOnline ? 'Preparing secure QR pass…' : 'Reconnect to verify QR'}</span>}</div>
        <div className="booking-print-stub-copy"><h2>Show this at the gate</h2><strong>{user?.name ?? 'Student account'}</strong><p>{booking.bed.room.floor.hostel.name}{booking.bed.room.floor.block ? ` ${booking.bed.room.floor.block.name}` : ''}, room {printRoom}, bed {printBed}</p><p>Arrival {printArrivalText}</p><span>{booking.reference ?? 'Reference pending'}</span></div>
      </footer>
    </article>
    <div className="flex flex-col gap-5 lg:col-span-8">
      <section aria-label="Confirmed accommodation" className="rounded-3xl bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><Link to="/student" className="text-lg font-semibold tracking-tight text-slate-950 hover:text-indigo-700">{booking.event.name}</Link><button type="button" onClick={()=>void copyReference()} disabled={!booking.reference} className="ml-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1.5 align-middle text-xs font-medium text-slate-600 hover:bg-slate-100"><span className="truncate">{booking.reference ?? 'Reference pending'}</span>{copied?<Check size={13}/>:<Copy size={13}/>}<span>{copied?'Copied ✓':'Copy'}</span></button></div><span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">{checkoutDone?'Completed':booking.status==='CONFIRMED'?'Confirmed':booking.status}</span></div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{[
          ['Hostel & block',booking.bed.room.floor.block ? `${booking.bed.room.floor.hostel.name} · Block ${booking.bed.room.floor.block.name}` : booking.bed.room.floor.hostel.name],
          ['Floor & room',`${booking.bed.room.floor.label} · Room ${booking.bed.room.number}`],
          ['Assigned bed',`${booking.bed.label}${booking.phase?.name?' · '+booking.phase.name:''}`],
          ['Stay window',`${calendarDate(booking.startsAt)} – ${calendarDate(booking.endsAt)}`],
        ].map(([label,value])=><div key={label} className="min-w-0 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5"><p className="text-[11px] font-medium text-slate-500">{label}</p><p className="mt-1.5 break-words text-sm font-semibold leading-5 text-slate-900">{value}</p>{label==='Stay window'&&<p className="mt-1 text-[11px] text-slate-500">{time(booking.startsAt,booking.event.timezone)} → {time(booking.endsAt,booking.event.timezone)}</p>}</div>)}</div>
        <div className="mt-4 border-t border-slate-100 pt-4"><ol aria-label="Check-in journey" className="grid grid-cols-2 gap-2 sm:grid-cols-4">{stageItems.map((item,index)=><li key={item.label} className={'flex min-h-9 items-center gap-2 rounded-full px-3 py-2 text-[11px] font-medium '+(item.complete?'bg-emerald-50 text-emerald-800':'bg-slate-50 text-slate-500')}><span className="grid size-5 shrink-0 place-items-center rounded-full bg-white text-[10px]">{item.complete?<Check size={12}/>:index+1}</span><span>{['Bed confirmed','Arrival slot reserved','Gate QR verification','Departure & checkout'][index]}{item.complete?' ✓':''}</span></li>)}</ol></div>
      </section>
      {booking.status === 'CONFIRMED' && !checkedIn && !checkoutDone && <section className="print:hidden rounded-3xl bg-white/75 p-5 backdrop-blur-md"><h2 className="font-semibold">Need to cancel this booking?</h2><p className="mt-1 text-sm text-slate-600">Cancellation is subject to the phase deadline. The server will confirm whether this reservation can still be cancelled.</p><Button type="button" variant="outline" className="mt-3 min-h-11 rounded-full border-rose-200 text-rose-800 hover:bg-rose-50" disabled={cancelBooking.isPending} onClick={() => {
        if (!window.confirm(t('bookingActions.cancelConfirmed'))) return
        cancelBooking.mutate({ path: '/student/events/' + booking.event.id + '/bookings/' + booking.id, method: 'DELETE' }, {
          onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['immersion', user?.id, '/student/bookings'] }) },
        })
      }}>{cancelBooking.isPending ? 'Cancelling…' : 'Cancel booking'}</Button>{cancelBooking.error && <p role="alert" className="mt-2 text-sm text-rose-800">{cancelBooking.error.message}</p>}</section>}
      <section aria-label="Arrival appointment" className="rounded-3xl bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div><h2 className="text-lg font-semibold tracking-tight">Arrival appointment</h2><p className="mt-1 text-sm text-slate-500">Choose an available reporting time for your assigned hostel.</p></div>
        {slots.isLoading ? <p className="mt-4 text-sm text-slate-500">Loading reporting times…</p> : slots.isError ? <p role="alert" className="mt-4 rounded-2xl bg-rose-50 p-3 text-sm text-rose-800">Arrival times could not be loaded. You can retry by revisiting this page.</p> : slots.data?.current ? <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Reserved reporting time</p><p className="mt-1 font-semibold">{time(slots.data.current.slot.startsAt,booking.event.timezone)} – {time(slots.data.current.slot.endsAt,booking.event.timezone)}</p></div><span className="rounded-full bg-white/80 px-3 py-1.5 text-xs font-medium text-indigo-800">{slots.data.current.slot.counter?.name ?? 'Hostel arrival counter'}{slots.data.current.slot.counter?.location ? ' · ' + slots.data.current.slot.counter.location : ''}</span>{slots.data.current.arrivalDelay && <p className="w-full text-sm text-amber-800">Delay reported: {slots.data.current.arrivalDelay.reason}</p>}</div> : <p className="mt-4 text-sm text-slate-600">No arrival time selected.</p>}
        <div className="mt-4"><Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={downloadCalendar}>{t('accommodation.calendarDownload')}</Button>{calendarError && <p role="alert" className="mt-2 text-sm text-rose-800">{calendarError}</p>}</div>
        {!!slots.data?.slots.length && <div className="mt-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-12"><label className="space-y-1.5 text-xs font-medium text-slate-600 sm:col-span-7">Available reporting time<select className="block min-h-11 w-full rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white" value={slotId} onChange={e => setSlotId(e.target.value)}><option value="">Choose a time</option>{slots.data.slots.filter(item => item.remaining > 0).map(item => <option key={item.id} value={item.id}>{time(item.startsAt,booking.event.timezone)} – {time(item.endsAt,booking.event.timezone)} · {item.remaining} spaces</option>)}</select></label><Button type="button" className="min-h-11 rounded-full bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 sm:col-span-3" disabled={!slotId || slotSave.isPending} onClick={() => slotSave.mutate({ path: '/student/bookings/' + booking.id + '/arrival-slot', method: 'POST', data: { slotId } })}>Save arrival time</Button>{slots.data.current && <Button type="button" variant="outline" className="min-h-11 rounded-full border-slate-200 text-xs font-medium sm:col-span-2" disabled={slotSave.isPending} onClick={() => slotSave.mutate({ path: '/student/bookings/' + booking.id + '/arrival-slot', method: 'DELETE' })}>Cancel time</Button>}</div>}
        <div className="mt-5 border-t border-slate-100 pt-5"><h3 className="font-semibold">Report a delay</h3><p className="mt-1 text-sm text-slate-500">Let the hostel team know if your arrival time changes.</p><div className="mt-3 flex flex-wrap gap-2">{['Train delayed','Flight delayed','Arriving next morning'].map(reason=><button key={reason} type="button" onClick={()=>setDelay(current=>current ? current + ' · ' + reason : reason)} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">{reason}</button>)}</div><form className="mt-3 grid gap-3 sm:grid-cols-12 sm:items-end" onSubmit={e => { e.preventDefault(); slotSave.mutate({ path: '/student/bookings/' + booking.id + '/delay', method: 'POST', data: { arrival: new Date(estimatedArrival).toISOString(), message: delay, assistanceRequested: false } }, { onSuccess: () => { setDelay(''); setEstimatedArrival('') } }) }}><label className="space-y-1.5 text-xs font-medium text-slate-600 sm:col-span-4">Estimated arrival<input type="datetime-local" required className="block min-h-11 w-full rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3 text-sm font-normal focus:bg-white focus:border-slate-900" value={estimatedArrival} onChange={e => setEstimatedArrival(e.target.value)} /></label><label className="space-y-1.5 text-xs font-medium text-slate-600 sm:col-span-5">Message to the hostel team<input className="block min-h-11 w-full rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3 text-sm font-normal focus:bg-white focus:border-slate-900" value={delay} onChange={e => setDelay(e.target.value)} maxLength={600} placeholder="Optional details" /></label><Button type="submit" className="min-h-11 rounded-full bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 sm:col-span-3" disabled={!estimatedArrival || slotSave.isPending}>Report a delay</Button></form>{slotSave.error && <ErrorState message={slotSave.error.message} />}{slotSave.isSuccess && <p role="status" className="mt-2 text-sm text-emerald-800">Your arrival update was saved.</p>}</div>
      </section>
      <section className="rounded-3xl bg-white/75 p-5 backdrop-blur-md"><div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white/90 p-4"><div><h2 className="font-semibold">Departure and checkout</h2><p className="mt-1 max-w-2xl text-sm text-slate-500">Checkout opens after staff records your physical admission. If you did not check in, contact the hostel office to close your reservation correctly.</p></div><span className={'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold '+(checkedIn?'bg-emerald-50 text-emerald-800':'bg-slate-100 text-slate-600')}>{checkedIn?'Available after check-in':'Unlocks at check-in'}</span></div><StudentCheckout bookingId={booking.id} /></section>
      {pastClaims.length>0&&<details className="group rounded-3xl bg-white/75 p-5 backdrop-blur-md"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white/90 p-4 font-semibold"><span>Past &amp; cancelled claims ({pastClaims.length})</span><ChevronDown size={17} className="transition-transform group-open:rotate-180"/></summary><ul className="mt-3 space-y-2">{pastClaims.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-white/90 p-4 text-sm"><div><p className="font-medium">{item.reference ?? `${item.bed.room.number} · ${item.bed.label}`} · {item.status==='EXPIRED'?'Expired':item.admission?.checkout?'Completed':'Cancelled'}</p><p className="mt-1 text-xs text-slate-500">{item.event.name} · {item.bed.room.floor.hostel.name} · Room {item.bed.room.number} · Bed {item.bed.label}</p><p className="mt-1 text-xs text-slate-500">{time(item.startsAt,item.event.timezone)} – {time(item.endsAt,item.event.timezone)}</p></div><Link to="/student/bookings?view=history" className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">View record</Link></li>)}</ul></details>}
    </div>
    <aside className="flex flex-col gap-5 lg:col-span-4">
      <section aria-label="Digital allotment pass" className="rounded-3xl bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div><h2 className="text-lg font-semibold tracking-tight">Digital allotment pass</h2><p className="mt-1 text-sm text-slate-500">Show this pass at your assigned hostel counter.</p></div>{!networkOnline && <p role="status" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Device is offline. Pass validity cannot be checked; only a saved copy is available and it cannot authorize admission.</p>}{activePass?.requiresReissue && <p role="status" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">This older pass cannot be recovered securely. Reissue it to create a new QR; previously printed copies will stop working.</p>}<div className="mt-4 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-5 text-white shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-semibold tracking-[.14em] text-indigo-200">IIT PATNA · {booking.bed.room.floor.hostel.name.toUpperCase()}</p><p className="mt-2 text-xs text-indigo-100">{booking.event.name}</p></div><span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold uppercase">{booking.phase?.name ?? 'Confirmed'}</span></div><div className="my-4 flex size-[152px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-2">{onlinePass?.qrSvg && onlinePass.status === 'ACTIVE' ? <div className="h-[136px] w-[136px] [&_svg]:block [&_svg]:h-full [&_svg]:w-full" role="img" aria-label="Secure digital allotment QR code" dangerouslySetInnerHTML={{ __html: onlinePass.qrSvg }} /> : !networkOnline && !offlinePassExpired && offlinePass?.qrDataUrl ? <img src={offlinePass.qrDataUrl} width="136" height="136" alt="Saved QR image; current validity is unverified" /> : <div className="flex flex-col items-center gap-2 text-slate-400"><QrCode size={56} strokeWidth={1.4}/><span className="text-center text-xs">{save.isPending?'Preparing secure QR pass…':passQuery.isLoading?'Loading pass…':networkOnline?activePass?.requiresReissue?'Reissue this pass to recover its QR':'Choose Get QR pass to issue your pass':offlinePassExpired?'Saved pass has expired':'No offline pass copy is saved on this device'}</span></div>}</div><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold text-white">{booking.reference ?? 'Reference pending'}</span><span className="text-xs text-indigo-100">Room {booking.bed.room.number} · {booking.bed.label}</span></div><div className="mt-3 flex items-center justify-between border-t border-white/15 pt-3 text-xs text-indigo-100"><span>{time(booking.startsAt,booking.event.timezone)}</span><span>{onlinePass?.expiresAt?`Pass expires ${time(onlinePass.expiresAt,booking.event.timezone)}`:'Saved validity unverified'}</span></div></div><div className="mt-4 grid grid-cols-2 gap-2.5"><Button type="button" variant="outline" className="min-h-10 rounded-full border-slate-200 text-xs font-semibold" disabled={!networkOnline || save.isPending} onClick={()=>save.mutate({path:'/student/bookings/'+booking.id+'/pass/issue',method:'POST',data:hasPass?{reissue:true}:{}})}><QrCode size={14}/>{hasPass?'Regenerate / Reissue Pass':'Get QR pass'}</Button><Button type="button" className="min-h-10 rounded-full bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800" onClick={()=>void download()} disabled={!networkOnline || pdfPending}><Download size={14}/>{pdfPending?'Preparing PDF…':'Download PDF'}</Button><Button type="button" variant="outline" className="print:hidden min-h-10 rounded-full border-slate-200 text-xs font-semibold" onClick={()=>void printConfirmation()} disabled={!networkOnline || save.isPending || !onlinePass?.qrSvg}>Print confirmation</Button></div>{passQuery.isError&&<ErrorState message="The current pass could not be retrieved." />}{save.error&&<ErrorState message={save.error.message} />}{pdfError&&<ErrorState message={pdfError}/>}</section>
      {!activePass?.qrDataUrl && offlinePass && <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4"><h3 className="font-semibold text-amber-950">{offlinePassExpired ? 'Offline saved pass expired' : 'Offline saved pass · validity not verified'}</h3><p className="mt-1 text-sm text-amber-900">{offlinePass.hostel} · Room {offlinePass.room} · Bed {offlinePass.bed} · {offlinePass.phase}</p><p className="mt-1 text-xs text-amber-900">{offlinePassExpired ? 'The saved expiration time has passed according to this device clock. Do not use this copy for admission.' : `Saved ${new Date(offlinePass.savedAt).toLocaleString()}. Current validity is unknown while offline.`} A saved QR image does not authorize admission; staff must verify it online.</p>{!offlinePassExpired && <img className="mt-3 rounded-lg bg-white p-2" src={offlinePass.qrDataUrl} width="160" height="160" alt="Saved QR image; current validity is unverified" />}<Button type="button" variant="outline" className="mt-3 min-h-11" disabled={offlineBusy} onClick={() => void removeSavedPass()}>Remove offline copy</Button>{offlineError && <p role="alert" className="mt-2 text-sm text-rose-800">{offlineError}</p>}</section>}
      {activePass?.qrDataUrl && activePass.status === 'ACTIVE' && <section className="rounded-2xl border border-slate-200 bg-white p-4"><h3 className="font-semibold">Offline pass copy</h3><p className="mt-1 text-sm text-slate-600">Save a minimal pass copy on this device for viewing without a connection. Offline display cannot confirm revocation or authorize admission. Shared-device browser storage may be inspected by someone with access to this device.</p>{offlinePass ? <><p className="mt-2 text-xs text-slate-500">Saved {new Date(offlinePass.savedAt).toLocaleString()} · expires {new Date(offlinePass.expiresAt).toLocaleString()}</p><Button type="button" variant="outline" className="mt-2 min-h-11" disabled={offlineBusy} onClick={() => void removeSavedPass()}>Remove offline copy</Button></> : <Button type="button" variant="outline" className="mt-2 min-h-11" disabled={offlineBusy || !user || !activePass.instituteId} onClick={() => void saveForOffline()}>{offlineBusy ? 'Saving…' : 'Save for offline use'}</Button>}{offlineError && <p role="alert" className="mt-2 text-sm text-rose-700">{offlineError}</p>}</section>}
      <section className="rounded-3xl bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><h2 className="text-lg font-semibold tracking-tight">Check-in readiness</h2><p className="mt-1 text-sm text-slate-500">Bed claim, QR pass and arrival time status</p><div className="relative mx-auto mt-4 w-full max-w-[260px]"><svg viewBox="0 0 240 145" role="img" aria-label={`${readiness}% check-in readiness`} className="mx-auto w-full overflow-visible">{ticks}</svg><span className="absolute left-1/2 top-[44%] -translate-x-1/2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{readiness}%</span><div className="-mt-7 text-center"><p className="text-3xl font-semibold tracking-tight">{readiness}%</p><p className="mt-1 text-xs text-slate-500">{checkedIn?'Stay in progress':hasPass&&slots.data?.current?'Ready for gate scan':'Reservation confirmed'}</p></div></div><div className="mt-4 space-y-2 border-t border-slate-100 pt-4">{stageItems.map((item,index)=><div key={item.label} className="flex items-center gap-2 text-sm"><span className={'grid size-5 place-items-center rounded-full '+(item.complete?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-400')}>{item.complete?<Check size={12}/>:<span className="text-[10px]">{index+1}</span>}</span><span className={item.complete?'text-slate-800':'text-slate-500'}>{item.label}</span></div>)}</div><div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Desk</p><p className="mt-1 text-sm font-semibold">{slots.data?.current?.slot.counter?.name ?? 'Assigned hostel desk'}</p></div><div><p className="text-xs text-slate-500">Stay</p><p className="mt-1 text-sm font-semibold">{Math.max(0,Math.round((Date.parse(booking.endsAt)-Date.parse(booking.startsAt))/86400000))} nights</p></div></div></section>
    </aside>
  </motion.div>
}

function OfflinePassRevocationSync() {
  const user = useSession(state => state.session?.user)
  const queryClient = useQueryClient()
  const [onlineCycle, setOnlineCycle] = useState(0)
  useEffect(() => {
    const onOnline = () => setOnlineCycle(value => value + 1)
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [])
  useEffect(() => {
    if (!user || !navigator.onLine) return
    let cancelled = false
    void (async () => {
      try {
        // Revalidate the authenticated session and fetch current ownership and
        // reservation state before reconciling any private offline snapshot.
        const current = await authorized<{ items: StudentBookingRecord[] }>('/student/bookings')
        if (cancelled) return
        queryClient.setQueryData(['immersion', user.id, '/student/bookings'], current)
        const saved = await listOfflinePassesForOwner(user.id)
        await Promise.allSettled(saved.map(async item => {
        if (cancelled) return
        const booking = current.items.find(candidate => candidate.id === item.bookingId)
        if (!booking || booking.status !== 'CONFIRMED') {
          await removeOfflinePass(user.id, item.instituteId, item.bookingId)
          return
        }
        try {
          const current = await authorized<PassRecord | null>('/student/bookings/' + item.bookingId + '/pass')
          if (!current || current.status !== 'ACTIVE' || current.id !== item.passId || current.version !== item.version) {
            await removeOfflinePass(user.id, item.instituteId, item.bookingId)
          }
        } catch { /* Preserve the local copy when connectivity or authentication could not be revalidated. */ }
        }))
      } catch { /* Preserve local data when the session or authoritative API cannot be revalidated. */ }
    })()
    return () => { cancelled = true }
  }, [user?.id, onlineCycle, queryClient])
  return null
}

export function MyBookings({ defaultView }: { defaultView?: 'passes' }) {
  const [searchParams] = useSearchParams()
  const passesView = searchParams.get('view') === 'passes' || defaultView === 'passes'
  const historyView = searchParams.get('view') === 'history'
  const arrivalView = searchParams.get('view') === 'arrival'
  const activeSection = passesView ? 'passes' : historyView ? 'history' : arrivalView ? 'arrival' : 'current'
  return <>
    <Heading title={passesView ? 'Digital pass' : historyView ? 'Booking history' : arrivalView ? 'Arrival and departure' : 'My bookings'} detail={passesView ? 'Your QR entry pass and arrival details appear with confirmed accommodation.' : historyView ? 'Cancelled, expired and completed stays remain available here.' : arrivalView ? 'Manage your arrival time, check-in pass and checkout.' : 'Your current valid accommodation reservation.'} back="/student/immersions" />
    <nav aria-label="My stay sections" className="flex flex-wrap gap-2">{[['My bookings','/student/bookings','current'],['Digital pass','/student/stay/pass','passes'],['Arrival and departure','/student/bookings?view=arrival','arrival'],['Booking history','/student/bookings?view=history','history'],['Requests','/student/requests','requests']].map(([label,to,view])=><Link key={to} to={to} aria-current={activeSection===view?'page':undefined} className={'inline-flex min-h-9 items-center rounded-full px-4 text-sm font-medium '+(activeSection===view?'bg-slate-900 text-white':'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}>{label}</Link>)}</nav>
    <Data<{ items: StudentBookingRecord[] }> path="/student/bookings" render={data => {
      const historyStatus = (booking: StudentBookingRecord) => ['CANCELLED', 'EXPIRED', 'REJECTED', 'WITHDRAWN'].includes(booking.status) || !!booking.admission?.checkout
      const items = passesView || arrivalView ? data.items.filter(booking => booking.status === 'CONFIRMED' && !historyStatus(booking))
        : historyView ? data.items.filter(historyStatus)
          : data.items.filter(booking => ['HOLD', 'CONFIRMED', 'WAITLISTED'].includes(booking.status) && !historyStatus(booking))
      const pastClaims = data.items.filter(historyStatus)
      const passSync = <OfflinePassRevocationSync />
      if (!items.length) return <>{passSync}<Nothing text={passesView ? 'A digital pass will appear here after a booking is confirmed.' : historyView ? 'You do not have any booking history yet.' : 'You do not have a current reservation yet. When your phase booking window is open, continue from Overview to book your bed.'} /></>
      if (historyView) return <>{passSync}<section className="rounded-3xl bg-white/75 p-5 backdrop-blur-md"><h2 className="font-semibold">Past &amp; cancelled claims ({items.length})</h2><ul className="mt-3 space-y-2">{items.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white/90 p-4"><div><p className="font-medium">{item.event.name} · {item.status==='EXPIRED'?'Expired':item.admission?.checkout?'Completed':'Cancelled'}</p><p className="mt-1 text-sm text-slate-600">{item.bed.room.floor.hostel.name}{item.bed.room.floor.block?' · Block '+item.bed.room.floor.block.name:''} · {item.bed.room.floor.label} · Room {item.bed.room.number} · Bed {item.bed.label}</p><p className="mt-1 text-xs text-slate-500">{time(item.startsAt,item.event.timezone)} – {time(item.endsAt,item.event.timezone)}{item.reference?' · '+item.reference:''}</p>{item.admission?.checkout&&<Link to="/student/feedback" className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-blue-800 underline underline-offset-4">Share post-stay feedback</Link>}</div><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{item.status==='EXPIRED'?'Expired':item.admission?.checkout?'Completed':'Cancelled'}</span></li>)}</ul></section></>
      return <div className="space-y-5">{passSync}{items.map(booking=>booking.status==='CONFIRMED' ? <ArrivalPass key={booking.id} booking={booking} pastClaims={activeSection==='current'?pastClaims:[]} /> : <article key={booking.id} className="rounded-3xl bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex flex-wrap items-start justify-between gap-3"><div><Link to="/student" className="text-lg font-semibold tracking-tight hover:text-indigo-700">{booking.event.name}</Link><p className="mt-2 text-sm text-slate-600">{booking.bed.room.floor.hostel.name} · Room {booking.bed.room.number} · Bed {booking.bed.label}</p><p className="mt-1 text-xs text-slate-500">{time(booking.startsAt,booking.event.timezone)} – {time(booking.endsAt,booking.event.timezone)}{booking.reference?' · '+booking.reference:''}</p>{booking.status === 'HOLD' && booking.phase?.id && <Link to={'/student/immersions/phase/' + booking.phase.id} className="mt-3 inline-flex min-h-10 items-center rounded-full bg-slate-900 px-4 text-sm font-semibold text-white">Resume reservation review</Link>}</div><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">{booking.status}</span></div></article>)}</div>
    }} />
  </>
}
