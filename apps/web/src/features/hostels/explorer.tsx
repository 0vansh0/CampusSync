import { useEffect, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import * as Dialog from '@radix-ui/react-dialog'
import { BedDouble, Pencil, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Badge, Input, Table } from '@/components/ui/surfaces'
import { Field, Heading, itemName, Nothing, Pager, params, Picker, Result, root, selectClass, Status, statusText, type Item, type Page } from './inventory'

export function Explorer({ hostelId, staff = false }: { hostelId: string; staff?: boolean }) {
  const [block, setBlock] = useState('')
  const [floor, setFloor] = useState('')
  const [search, setSearch] = useState('')
  const [capacity, setCapacity] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Item>()
  const selectedButton = useRef<HTMLButtonElement | null>(null)
  const base = root + '/' + hostelId
  return <>
    <Heading title={staff ? 'Assigned hostel' : 'Inventory explorer'} description="Schematic inventory view. Locations, layouts and capacities shown for demo hostels are synthetic." />
    <Result<Item> path={'/hostels/' + hostelId}>{hostel => <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-white p-4">
      <span className="font-semibold">{itemName(hostel)}</span><Status value={hostel.effective} />{hostel.isDemo && <Badge>Synthetic inventory</Badge>}
      {staff && <Button asChild variant="outline"><Link to="/staff/hostel/maintenance">View restrictions</Link></Button>}
    </div>}</Result>
    <div className="grid gap-4 rounded-xl border border-border bg-white p-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Picker resource="blocks" label="Block" optional="All blocks and unblocked floors" filters={{ hostelId }} value={block === 'unblocked' ? '' : block} onChange={value => { setBlock(value); setFloor(''); setPage(1) }} />
        <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={block === 'unblocked'} onChange={event => { setBlock(event.target.checked ? 'unblocked' : ''); setFloor(''); setPage(1) }} /> Only floors without a block</label>
      </div>
      <Picker key={block} resource="floors" label="Floor" filters={{ hostelId, blockId: block || undefined }} value={floor} onChange={value => { setFloor(value); setPage(1) }} />
    </div>
    {floor ? <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Search rooms"><Input value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} placeholder="Number, wing or type" /></Field>
        <Field label="Capacity"><Input type="number" min={1} max={32} value={capacity} onChange={event => { setCapacity(event.target.value); setPage(1) }} placeholder="Any capacity" /></Field>
        <Field label="Effective status"><select className={selectClass} value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}><option value="">All statuses</option>{['ACTIVE', 'MAINTENANCE', 'BLOCKED', 'ARCHIVED'].map(value => <option key={value} value={value}>{statusText[value]}</option>)}</select></Field>
      </div>
      <Dialog.Root open={!!selected} onOpenChange={open => { if (!open) setSelected(undefined) }}>
        <Result<Page<Item>> path={'/rooms' + params({ hostelId, floorId: floor, q: search, capacity, effective: status, page, limit: 24 })}>{data => {
          return <>
          {data.items.length ? <VirtualRoomGrid items={data.items} selectedId={selected?.id} onSelect={(room, button) => { selectedButton.current = button; setSelected(room) }} /> : <Nothing text="No rooms match the selected floor and filters." />}
          <Pager {...data} onChange={setPage} />
        </>}}</Result>
        {selected && <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-slate-950/45" />
          <Dialog.Content onCloseAutoFocus={event => {
            event.preventDefault()
            selectedButton.current?.focus()
          }} className="fixed inset-y-0 right-0 z-40 w-full max-w-xl overflow-y-auto border-l border-border bg-background p-5 shadow-xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div><Dialog.Title className="text-xl font-semibold">Room {selected.number}</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-slate-600">{selected.floor?.label} · {selected.type} · {selected.capacity} physical beds</Dialog.Description></div>
              <Dialog.Close asChild><Button variant="ghost" type="button" aria-label="Close room details"><X /></Button></Dialog.Close>
            </div>
            <RoomPanel key={selected.id} id={selected.id} base={base} staff={staff} />
          </Dialog.Content>
        </Dialog.Portal>}
      </Dialog.Root>
    </> : <Nothing text="Select a floor to view its rooms and inspect individual beds." />}
  </>
}

function VirtualRoomGrid({ items, selectedId, onSelect }: { items: Item[]; selectedId?: string; onSelect: (room: Item, button: HTMLButtonElement) => void }) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const columns = useVirtualColumnCount()
  const rowCount = Math.ceil(items.length / columns)
  const virtualizer = useVirtualizer({ count: rowCount, getScrollElement: () => scrollRef.current, estimateSize: () => 150, overscan: 4 })
  return <div ref={scrollRef} className="max-h-[42rem] overflow-y-auto"><div className="relative" style={{ height: virtualizer.getTotalSize() }}>{virtualizer.getVirtualItems().map(row => <div key={row.key} data-index={row.index} ref={virtualizer.measureElement} className="absolute left-0 top-0 grid w-full grid-cols-2 gap-3 pb-3 sm:grid-cols-3 xl:grid-cols-5" style={{ transform: `translateY(${row.start}px)` }}>{items.slice(row.index * columns, (row.index + 1) * columns).map(room => <button key={room.id} type="button" aria-haspopup="dialog" aria-expanded={selectedId === room.id} onClick={event => onSelect(room, event.currentTarget)} className={'flex min-h-27 flex-col items-start justify-between gap-2 rounded-xl bg-white p-3.5 text-left hover:bg-blue-50/50 ' + (selectedId === room.id ? 'border-2 border-blue-600' : 'border border-border')}><span className="w-full break-words text-lg font-semibold">{room.number}</span><span className="flex items-center gap-1.5 text-xs text-slate-600"><BedDouble size={15} aria-hidden="true" />{room.capacity} physical beds</span><Status value={room.effective} /></button>)}</div>)}</div></div>
}

function useVirtualColumnCount() {
  const [columns, setColumns] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches ? 5 : typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches ? 3 : 2)
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1280px)')
    const medium = window.matchMedia('(min-width: 640px)')
    const update = () => setColumns(wide.matches ? 5 : medium.matches ? 3 : 2)
    wide.addEventListener('change', update); medium.addEventListener('change', update)
    return () => { wide.removeEventListener('change', update); medium.removeEventListener('change', update) }
  }, [])
  return columns
}

function RoomPanel({ id, base, staff }: { id: string; base: string; staff: boolean }) {
  const [page, setPage] = useState(1)
  return <div className="mt-5 space-y-5">
    <Result<Item> path={'/rooms/' + id}>{room => <>
      <div className="rounded-xl border border-border bg-white p-4 text-sm">
        <div className="flex items-center justify-between gap-2"><Status value={room.effective} />{!staff && <Button variant="outline" asChild><Link to={base + '/rooms/' + id + '/edit'}><Pencil /> Edit room</Link></Button>}</div>
        {room.wing && <p className="mt-2">Wing · {room.wing}</p>}
        {!!room.facilities?.length && <p className="mt-2">Facilities · {room.facilities.join(', ')}</p>}
        {!!room.accessibility?.length && <p className="mt-2">Accessibility · {room.accessibility.join(', ')}</p>}
        {room.notes && <p className="mt-2 whitespace-pre-wrap text-slate-600">{room.notes}</p>}
      </div>
    </>}</Result>
    <h3 className="font-semibold">Bed records</h3>
    <Result<Page<Item>> path={'/beds' + params({ roomId: id, page, limit: 16 })}>{data => <>
      {data.items.length ? <div className="max-sm:[&_td]:px-2.5 max-sm:[&_th]:px-2.5"><Table columns={['Label', 'Saved status', 'Effective status', ...(staff ? [] : ['Actions'])]}>
        {data.items.map(bed => <tr key={bed.id}><td className="font-semibold">{bed.label}</td>
          <td><Status value={bed.status} /></td><td><Status value={bed.effective} /></td>
          {!staff && <td><Link className="font-medium text-blue-700" to={base + '/beds/' + bed.id + '/edit'}>Edit<span className="sr-only"> {bed.label}</span></Link></td>}
        </tr>)}
      </Table></div> : <Nothing text="This room has no bed records." />}
      <Pager {...data} onChange={setPage} />
    </>}</Result>
  </div>
}
