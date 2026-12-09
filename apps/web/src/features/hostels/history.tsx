import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { ErrorState, Input, Modal, Table } from '@/components/ui/surfaces'
import { authorized } from '@/services/api'
import { Field, Heading, inventory, kind, Menu, Nothing, Pager, params, Picker, Result, root, selectClass, Status, textareaClass, timestamp, useInventory, type Item, type Page, type Resource, type Restriction, type Summary } from './inventory'

export function Restrictions({ hostelId, staff = false }: { hostelId?: string; staff?: boolean }) {
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState('')
  const [creating, setCreating] = useState(false)
  const client = useQueryClient()
  const cancel = useMutation({
    mutationFn: (id: string) => authorized(inventory + '/maintenance/' + id, { method: 'DELETE' }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ['inventory'] }) },
  })
  return <>
    <Heading title="Maintenance management" description="Review scheduled and current restrictions. Parent restrictions apply to dependent inventory." back={staff ? '/staff/hostel' : hostelId ? undefined : root}
      actions={!staff && <Button type="button" onClick={() => setCreating(value => !value)}>{creating ? 'Close form' : 'Schedule restriction'}</Button>} />
    {!staff && !hostelId && <Menu />}
    {creating && <RestrictionForm key={hostelId ?? 'all'} hostelId={hostelId} onSaved={() => setCreating(false)} />}
    {!hostelId && !staff && <Picker resource="hostels" label="Filter by hostel" optional="All hostels" value={filter} onChange={value => { setFilter(value); setPage(1) }} />}
    {cancel.error && <ErrorState message={cancel.error.message} />}
    <Result<Page<Restriction>> path={'/maintenance' + params({ hostelId: hostelId || filter, page })}>{data => <>
      {data.items.length ? <Table columns={['Target', 'Restriction', 'Period (IST)', 'Reason', 'Schedule', ...(staff ? [] : ['Actions'])]}>
        {data.items.map(item => {
          const target = item.block?.name ?? item.floor?.label ?? item.room?.number ?? item.bed?.label
          const now = Date.now()
          const phase = item.cancelledAt ? 'Cancelled' : item.endsAt && Date.parse(item.endsAt) <= now ? 'Ended' : Date.parse(item.startsAt) > now ? 'Scheduled' : 'In effect'
          return <tr key={item.id}>
            <td><p className="font-semibold">{item.hostel.name}</p>{target && <p className="text-xs text-slate-600">{item.kind.toLowerCase()} · {target}</p>}</td>
            <td><Status value={item.state} /></td><td className="min-w-36">{timestamp(item.startsAt)}<br />{item.endsAt ? timestamp(item.endsAt) : 'Until restored'}</td>
            <td className="min-w-42">{item.reason}</td><td>{phase}</td>
            {!staff && <td>{(phase === 'Scheduled' || phase === 'In effect') && <Modal title="Cancel this restriction?" description="Other restrictions and saved statuses will continue to apply." trigger={<Button type="button" variant="outline">Cancel restriction</Button>}>
              {cancel.error && <ErrorState message={cancel.error.message} />}
              <Button type="button" className="mt-2" disabled={cancel.isPending} onClick={() => cancel.mutate(item.id)}>Confirm cancellation</Button>
            </Modal>}</td>}
          </tr>
        })}
      </Table> : <Nothing text="There are no maintenance or blocking records for this selection." />}
      <Pager {...data} onChange={setPage} />
    </>}</Result>
  </>
}

function RestrictionForm({ hostelId, onSaved }: { hostelId?: string; onSaved: () => void }) {
  const client = useQueryClient()
  const [hostel, setHostel] = useState(hostelId ?? '')
  const [resource, setResource] = useState<Resource>('hostels')
  const [target, setTarget] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [localError, setLocalError] = useState('')
  const targetId = resource === 'hostels' ? hostel : target
  const detail = useInventory<Item>(targetId ? '/' + resource + '/' + targetId : undefined)
  const mutation = useMutation({
    mutationFn: (body: unknown) => authorized(inventory + '/maintenance', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ['inventory'] }); onSaved() },
  })
  const protections = detail.data?.protectedBeds ?? 0
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLocalError('')
    if (!targetId) { setLocalError('Select a restriction target.'); return }
    const fields = new FormData(event.currentTarget)
    const start = String(fields.get('start') || '')
    const end = String(fields.get('end') || '')
    mutation.mutate({
      kind: kind[resource], targetId, state: fields.get('state'), reason: fields.get('reason'),
      startsAt: start ? new Date(start).toISOString() : new Date().toISOString(), endsAt: end ? new Date(end).toISOString() : null,
      acknowledgeProtected: acknowledged,
    })
  }
  return <form className="space-y-4 rounded-xl border border-border bg-white p-5" onSubmit={submit}>
    <div className="grid gap-4 sm:grid-cols-2">
      {!hostelId && <Picker resource="hostels" label="Hostel" value={hostel} onChange={value => { setHostel(value); setTarget(''); setAcknowledged(false) }} />}
      <Field label="Restrict"><select className={selectClass} value={resource} onChange={event => { setResource(event.target.value as Resource); setTarget(''); setAcknowledged(false) }}>
        <option value="hostels">Entire hostel</option><option value="blocks">Block</option><option value="floors">Floor</option><option value="rooms">Room</option><option value="beds">Bed</option>
      </select></Field>
      {resource !== 'hostels' && <Picker key={resource + hostel} resource={resource} label="Target record" filters={{ hostelId: hostel }} value={target} disabled={!hostel} onChange={value => { setTarget(value); setAcknowledged(false) }} />}
      <Field label="Restriction type"><select name="state" className={selectClass}><option value="MAINTENANCE">Maintenance</option><option value="BLOCKED">Blocked</option></select></Field>
      <Field label="Start time" hint="Browser local time. Leave blank to start now."><Input name="start" type="datetime-local" /></Field>
      <Field label="End time" hint="Browser local time. Leave blank to restore manually."><Input name="end" type="datetime-local" /></Field>
    </div>
    <Field label="Reason"><textarea name="reason" required maxLength={500} className={textareaClass} /></Field>
    {protections > 0 && <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
      <input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} /> I acknowledge that this restriction affects {protections} protected bed(s).
    </label>}
    {(localError || mutation.error) && <ErrorState message={localError || mutation.error?.message || 'Could not schedule the restriction.'} />}
    <Button type="submit" disabled={mutation.isPending || (protections > 0 && !acknowledged)}>{mutation.isPending ? 'Scheduling…' : 'Save restriction'}</Button>
  </form>
}

type ImportRecord = { id: string; actor: { name: string }; summary: Summary; createdAt: string }
type AuditRecord = { id: string; actor?: { name: string }; action: string; targetType: string; targetId?: string; inventoryHostelId?: string; createdAt: string }
export function History({ imports = false, hostelId }: { imports?: boolean; hostelId?: string }) {
  const [page, setPage] = useState(1)
  return <>
    <Heading title={imports ? 'Import history' : 'Inventory activity'} description={imports ? 'Review committed imports and their changes.' : 'Review recorded inventory changes, restrictions, and bulk actions.'} back={hostelId ? undefined : root} />
    {!hostelId && <Menu />}
    {imports ? <Result<Page<ImportRecord>> path={'/imports/history' + params({ page })}>{data => <>
      {data.items.length ? <Table columns={['Committed (IST)', 'Administrator', 'Rooms created', 'Beds created', 'Updated', 'Skipped']}>
        {data.items.map(item => <tr key={item.id}><td>{timestamp(item.createdAt)}</td><td>{item.actor.name}</td><td>{item.summary.rooms}</td><td>{item.summary.beds}</td><td>{item.summary.updated}</td><td>{item.summary.skipped}</td></tr>)}
      </Table> : <Nothing text="No imports have been committed." />}<Pager {...data} onChange={setPage} />
    </>}</Result> : <Result<Page<AuditRecord>> path={'/activity' + params({ hostelId, page })}>{data => <>
      {data.items.length ? <Table columns={['Time (IST)', 'Administrator', 'Action', 'Record']}>
        {data.items.map(item => <tr key={item.id}><td>{timestamp(item.createdAt)}</td><td>{item.actor?.name ?? 'Removed user'}</td><td>{item.action.replace('INVENTORY_', '').toLowerCase().replaceAll('_', ' ')}</td><td><span className="text-xs">{item.targetType} {item.targetId}</span></td></tr>)}
      </Table> : <Nothing text="No inventory activity has been recorded for this selection." />}<Pager {...data} onChange={setPage} />
    </>}</Result>}
  </>
}
