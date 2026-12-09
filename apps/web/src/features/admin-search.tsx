import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { getData, useSession } from '@/services/api'

type SearchItem = { type: string; id: string; title: string; description: string; to: string }
type SearchResponse = { items: SearchItem[] }

const categoryLabel: Record<string, string> = {
  student: 'Students', booking: 'Reservations', hostel: 'Hostels', room: 'Rooms', bed: 'Beds', immersion: 'Immersions', phase: 'Phases', support: 'Support cases', maintenance: 'Maintenance tasks', department: 'Departments', staff: 'Staff', 'accommodation-request': 'Accommodation requests', 'room-swap': 'Room swaps', waitlist: 'Waitlist',
}

export function AdminGlobalSearch() {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const resultRefs = useRef<Array<HTMLButtonElement | null>>([])
  const userId = useSession(state => state.session?.user.id)
  const navigate = useNavigate()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen(true)
      } else if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(value.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [value])

  const search = useQuery({
    queryKey: ['admin-global-search', userId, query],
    queryFn: ({ signal }) => getData<SearchResponse>(`/admin/search?q=${encodeURIComponent(query)}`, signal),
    enabled: open && query.length >= 2,
    staleTime: 10_000,
  })
  const items = search.data?.items ?? []
  const groups = useMemo(() => items.reduce<Record<string, SearchItem[]>>((result, item) => {
    ;(result[item.type] ??= []).push(item)
    return result
  }, {}), [items])

  useEffect(() => { setActiveIndex(0); resultRefs.current = [] }, [items])
  useEffect(() => { resultRefs.current[activeIndex]?.focus() }, [activeIndex])

  function handleResultKeys(event: ReactKeyboardEvent, index: number) {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActiveIndex(Math.min(items.length - 1, index + 1)) }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex(Math.max(0, index - 1)) }
    if (event.key === 'Enter') {
      event.preventDefault()
      const item = items[index]
      if (item) { setOpen(false); navigate(item.to) }
    }
  }

  return <>
    <div className="flex justify-end">
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600" aria-keyshortcuts="Control+K Meta+K">
        <Search size={16} aria-hidden="true"/><span>Search records</span><kbd className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">Ctrl K</kbd>
      </button>
    </div>
    {open && <div className="fixed inset-0 z-[120] flex items-start justify-center bg-slate-950/30 px-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false) }}>
      <section role="dialog" aria-modal="true" aria-labelledby="admin-search-title" className="w-full max-w-2xl overflow-hidden rounded-3xl border border-white bg-white shadow-[0_24px_60px_rgba(15,23,42,0.2)]">
        <h2 id="admin-search-title" className="sr-only">Search administration records</h2>
        <div className="flex items-center gap-3 border-b border-slate-100 px-5">
          <Search size={19} className="shrink-0 text-slate-400" aria-hidden="true"/>
          <input ref={inputRef} value={value} onChange={event => setValue(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); if (event.key === 'ArrowDown' && items.length) { event.preventDefault(); setActiveIndex(0) } }} placeholder="Search students, bookings, rooms, hostels…" className="h-16 min-w-0 flex-1 border-0 bg-transparent text-base outline-none placeholder:text-slate-400 focus:ring-0" aria-label="Search administration records" aria-controls="admin-search-results"/>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close search" className="grid size-9 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><X size={17}/></button>
        </div>
        <div id="admin-search-results" className="max-h-[60vh] overflow-y-auto p-3" aria-live="polite">
          {value.trim().length < 2 ? <p className="px-3 py-6 text-sm text-slate-500">Enter at least two characters. Roll numbers are matched exactly.</p>
            : search.isFetching ? <p className="px-3 py-6 text-sm text-slate-500">Searching authorized records…</p>
              : search.isError ? <p role="alert" className="px-3 py-6 text-sm text-rose-700">Search is unavailable. Close this panel and try again.</p>
                : !items.length ? <p className="px-3 py-6 text-sm text-slate-500">No matching records.</p>
                  : <div className="space-y-3">{Object.entries(groups).map(([type, records]) => <section key={type} aria-label={categoryLabel[type] ?? type}>
                    <h3 className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{categoryLabel[type] ?? type}</h3>
                    <ul role="listbox" aria-label={categoryLabel[type] ?? type} className="space-y-1">{records.map(item => {
                      const index = items.indexOf(item)
                      return <li key={`${item.type}:${item.id}`}><button ref={node => { resultRefs.current[index] = node }} type="button" role="option" aria-selected={activeIndex === index} onMouseEnter={() => setActiveIndex(index)} onClick={() => { setOpen(false); navigate(item.to) }} onKeyDown={event => handleResultKeys(event, index)} className={`w-full rounded-2xl px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${activeIndex === index ? 'bg-slate-100' : 'hover:bg-slate-50'}`}>
                        <span className="block text-sm font-medium text-slate-900">{item.title}</span><span className="mt-0.5 block text-xs leading-5 text-slate-500">{item.description}</span>
                      </button></li>
                    })}</ul>
                  </section>)}</div>}
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500"><span>Search is limited to records available to administrators.</span><span><kbd className="rounded border border-slate-200 px-1">↑</kbd> <kbd className="rounded border border-slate-200 px-1">↓</kbd> Navigate · Enter open · Esc close</span></div>
      </section>
    </div>}
  </>
}
