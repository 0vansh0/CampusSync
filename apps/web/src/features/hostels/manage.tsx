import { useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Eye, Pencil, Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ErrorState, Input, Modal, Table } from '@/components/ui/surfaces'
import { authorized } from '@/services/api'
import { Field, Heading, inventory, itemName, Nothing, Pager, params, physicalStatuses, Picker, Result, root, selectClass, singular, Status, statusText, textareaClass, timestamp, useInventory, type Item, type Page, type Resource } from './inventory'
import { InstituteSelect } from './overview'

const bedStates = ['ACTIVE', 'MAINTENANCE', 'BLOCKED', 'RETIRED']
export const optionsFor = (resource: Resource) => resource === 'beds' ? bedStates
  : physicalStatuses.filter(value => resource === 'hostels' ? value !== 'BLOCKED' : value !== 'TEMPORARILY_CLOSED')

export function StatusSelect({ resource, value, onChange, all = false }: { resource: Resource; value: string; onChange: (value: string) => void; all?: boolean }) {
  return <select className={selectClass} value={value} onChange={event => onChange(event.target.value)}>
    {all && <option value="">All saved statuses</option>}
    {optionsFor(resource).map(status => <option key={status} value={status}>{statusText[status]}</option>)}
  </select>
}

export function Manage({ resource, hostelId }: { resource: Resource; hostelId: string }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('name')
  const [page, setPage] = useState(1)
  const [parent, setParent] = useState('')
  const parentResource = resource === 'beds' ? 'rooms' : resource === 'rooms' ? 'floors' : 'blocks'
  const base = root + '/' + hostelId + '/' + resource
  const parentKey = parentResource === 'rooms' ? 'roomId' : parentResource === 'floors' ? 'floorId' : 'blockId'
  const link = (item: Item) => base + '/' + item.id
  const heading = resource[0].toUpperCase() + resource.slice(1)
  return <>
    <Heading title={heading} description="Search records and compare their saved status with inherited restrictions." actions={<Button asChild><Link to={base + '/new'}><Plus /> Add {singular[resource]}</Link></Button>} />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Field label={'Search ' + resource}><Input value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} /></Field>
      <Field label="Saved status"><StatusSelect all resource={resource} value={status} onChange={value => { setStatus(value); setPage(1) }} /></Field>
      <Field label="Sort by"><select className={selectClass} value={sort} onChange={event => { setSort(event.target.value); setPage(1) }}><option value="name">Name or number</option><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></Field>
      {resource !== 'blocks' && <Picker resource={parentResource} label={'Filter by ' + singular[parentResource]} optional={'All ' + parentResource} filters={{ hostelId }} value={parent} onChange={value => { setParent(value); setPage(1) }} />}
    </div>
    <Result<Page<Item>> path={'/' + resource + params({ hostelId, [parentKey]: parent, q: query, status, sort, page })}>{data => <>
      {data.items.length ? <Table columns={['Record', 'Location / capacity', 'Saved status', 'Effective status', 'Actions']}>
        {data.items.map(item => <tr key={item.id}>
          <td className="font-semibold">{itemName(item)}{item.code && <span className="ml-2 text-xs font-normal text-slate-600">{item.code}</span>}</td>
          <td>{item.capacity ? item.capacity + ' beds · ' + (item.floor?.label ?? '') : item.level !== undefined ? 'Level ' + item.level : '—'}</td>
          <td><Status value={item.status} /></td><td><Status value={item.effective} /></td>
          <td><div className="flex gap-1"><Button variant="ghost" asChild><Link to={link(item)} aria-label={'View ' + itemName(item)}><Eye /></Link></Button><Button variant="ghost" asChild><Link to={link(item) + '/edit'} aria-label={'Edit ' + itemName(item)}><Pencil /></Link></Button></div></td>
        </tr>)}
      </Table> : <Nothing text={'No ' + resource + ' match these filters.'} />}
      <Pager {...data} onChange={setPage} />
    </>}</Result>
  </>
}

function Values({ values }: { values: Array<[string, ReactNode]> }) {
  return <dl className="grid gap-5 rounded-xl border border-border bg-white p-5 sm:grid-cols-2">
    {values.filter(([, value]) => value !== undefined && value !== null).map(([label, value]) => <div key={label}><dt className="text-xs font-semibold text-slate-600">{label}</dt><dd className="mt-1 break-words text-sm">{value}</dd></div>)}
  </dl>
}

export function ItemDetail({ resource, hostelId, id }: { resource: Resource; hostelId: string; id: string }) {
  const base = root + '/' + hostelId + '/' + resource
  return <Result<Item> path={'/' + resource + '/' + id}>{item => <>
    <Heading title={itemName(item)} description={singular[resource] + ' record'} actions={<Button asChild><Link to={base + '/' + id + '/edit'}>Edit {singular[resource]}</Link></Button>} />
    <Values values={[
      ['Record ID', item.id], ['Saved status', <Status value={item.status} />], ['Effective status', <Status value={item.effective} />],
      ['Capacity', item.capacity], ['Code', item.code], ['Wing', item.wing], ['Room type', item.type], ['Floor', item.floor?.label],
      ['Facilities', item.facilities?.join(', ') || undefined], ['Accessibility', item.accessibility?.join(', ') || undefined],
      ['Administrative notes', item.notes], ['Protected beds', item.protectedBeds], ['Last updated', timestamp(item.updatedAt)],
    ]} />
    {!!item.photos?.length && <div className="grid gap-3 sm:grid-cols-3">{item.photos.map(photo => <img key={photo} src={photo} alt={'Room ' + itemName(item)} referrerPolicy="no-referrer" className="h-36 w-full rounded-lg object-cover" />)}</div>}
  </>}</Result>
}

export function Editor({ resource, hostelId, id }: { resource: Resource; hostelId?: string; id?: string }) {
  return id ? <Result<Item> path={'/' + resource + '/' + id}>{item => <EditForm key={id} resource={resource} hostelId={hostelId} item={item} />}</Result>
    : <EditForm key={resource} resource={resource} hostelId={hostelId} />
}

function EditForm({ resource, hostelId, item }: { resource: Resource; hostelId?: string; item?: Item }) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const term = singular[resource]
  const parent = hostelId ? root + '/' + hostelId : root
  const listPath = resource === 'hostels' ? root : parent + '/' + resource
  const path = inventory + '/' + resource + (item ? '/' + item.id : '')
  const redirect = () => resource === 'hostels' && item ? parent : listPath
  const [selectedParent, setParent] = useState('')
  const [instituteId, setInstitute] = useState(item?.instituteId ?? '')
  const [status, setStatus] = useState(item?.status ?? 'ACTIVE')
  const [capacity, setCapacity] = useState(item?.capacity ?? 2)
  const [retire, setRetire] = useState<string[]>([])
  const [acknowledge, setAcknowledge] = useState(false)
  const [archiveAcknowledged, setArchiveAcknowledged] = useState(false)
  const [error, setError] = useState('')
  const protectedBeds = item?.protectedBeds ?? 0
  const listed = useInventory<Page<Item>>(resource === 'rooms' && item?.capacity && capacity < item.capacity
    ? '/beds' + params({ roomId: item.id, limit: 40, current: 'true' }) : undefined)
  const mutation = useMutation({
    mutationFn: ({ method, payload }: { method: string; payload: Record<string, unknown> }) =>
      authorized<Item>(path, { method, body: JSON.stringify(payload) }),
    onSuccess: result => {
      void client.invalidateQueries({ queryKey: ['inventory'] })
      void navigate(resource === 'hostels' && !item ? root + '/' + result.id : redirect())
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const data = new FormData(event.currentTarget)
    const value = (name: string) => String(data.get(name) ?? '').trim()
    const lines = (name: string) => value(name).split(/[\r\n,]+/).map(text => text.trim()).filter(Boolean)
    const body: Record<string, unknown> = { status, acknowledgeProtected: acknowledge }
    if (resource === 'hostels') {
      if (!item && !instituteId) { setError('Select an institute.'); return }
      Object.assign(body, { ...(!item && { instituteId }), name: value('name'), code: value('code'), audience: value('audience'), description: value('description'), location: value('location'), coverImage: value('coverImage') || null, facilities: lines('facilities'), contact: value('contact') || null })
    }
    if (resource === 'blocks') Object.assign(body, { ...(!item && { hostelId }), name: value('name'), code: value('code') })
    if (resource === 'floors') Object.assign(body, { ...(!item && { hostelId, blockId: selectedParent || null }), label: value('label'), level: Number(value('level')) })
    if (resource === 'rooms') {
      if (!item && !selectedParent) { setError('Select a floor.'); return }
      Object.assign(body, { ...(!item && { floorId: selectedParent }), number: value('number'), capacity, type: value('type'), wing: value('wing') || null, notes: value('notes') || null, facilities: lines('facilities'), accessibility: lines('accessibility'), photos: lines('photos') })
      if (lines('bedLabels').length) body.bedLabels = lines('bedLabels')
      if (capacity < (item?.capacity ?? 0)) body.retireBedIds = retire
    }
    if (resource === 'beds') {
      if (!item && !selectedParent) { setError('Select a room.'); return }
      Object.assign(body, { ...(!item && { roomId: selectedParent }), label: value('label'), notes: value('notes') || null })
    }
    mutation.mutate({ method: item ? 'PATCH' : 'POST', payload: body })
  }

  function field(label: string, name: keyof Item, defaultValue?: string | number, required = false, type = 'text') {
    return <Field label={label}><Input name={name} defaultValue={defaultValue} required={required} type={type} /></Field>
  }
  function multiline(label: string, name: string, value?: string | null, hint?: string) {
    return <Field label={label} hint={hint}><textarea className={textareaClass} name={name} defaultValue={value ?? ''} /></Field>
  }
  const action = resource === 'beds' ? 'Retire' : 'Archive'
  const warning = protectedBeds ? countText(protectedBeds) + ' protected beds are affected by restrictions on this record.' : ''
  return <>
    <Heading title={(item ? 'Edit ' : 'Create ') + term} back={listPath} description={item ? itemName(item) : 'Add a record to the physical inventory.'} />
    <form onSubmit={submit} className="max-w-4xl space-y-5 rounded-xl border border-border bg-white p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {resource === 'hostels' && <>
          {!item && <InstituteSelect value={instituteId} onChange={setInstitute} />}
          {field('Hostel name', 'name', item?.name, true)}{field('Hostel code', 'code', item?.code, true)}
          <Field label="Accommodation category"><select className={selectClass} name="audience" defaultValue={item?.audience?.toUpperCase() === 'WOMEN' ? 'WOMEN' : item?.audience?.toUpperCase() === 'MEN' ? 'MEN' : ''} required><option value="" disabled>Select a verified category</option><option value="MEN">Men’s hostel</option><option value="WOMEN">Women’s hostel</option></select></Field>{field('Campus location', 'location', item?.location)}
          {field('Administrative contact', 'contact', item?.contact ?? '')}{field('Cover image URL', 'coverImage', item?.coverImage ?? '', false, 'url')}
        </>}
        {resource === 'blocks' && <>{field('Block name', 'name', item?.name, true)}{field('Block code', 'code', item?.code, true)}</>}
        {resource === 'floors' && <>
          {!item && <Picker resource="blocks" label="Block" optional="No block" filters={{ hostelId }} value={selectedParent} onChange={setParent} />}
          {field('Floor label', 'label', item?.label, true)}{field('Floor level', 'level', item?.level ?? 0, true, 'number')}
        </>}
        {resource === 'rooms' && <>
          {!item && <Picker resource="floors" label="Floor" filters={{ hostelId }} value={selectedParent} onChange={setParent} />}
          {field('Room number', 'number', item?.number, true)}{field('Room type', 'type', item?.type ?? 'Standard', true)}
          {field('Wing', 'wing', item?.wing ?? '')}
          <Field label="Room capacity"><Input required type="number" min={1} max={32} value={capacity} onChange={event => { setCapacity(Number(event.target.value)); setRetire([]) }} /></Field>
          {(!item || capacity > (item.capacity ?? 0)) && multiline('New bed labels', 'bedLabels', '', 'Optional. Enter one label per new bed, separated by commas or lines.')}
        </>}
        {resource === 'beds' && <>
          {!item && <Picker resource="rooms" label="Room" filters={{ hostelId }} value={selectedParent} onChange={setParent} />}
          {field('Bed label', 'label', item?.label, true)}
        </>}
        <Field label="Saved status"><StatusSelect resource={resource} value={status} onChange={setStatus} /></Field>
        {resource === 'hostels' && <>{multiline('Description', 'description', item?.description)}{multiline('Facilities', 'facilities', item?.facilities?.join('\n'), 'Enter one facility per line.')}</>}
        {resource === 'rooms' && <>
          {multiline('Facilities', 'facilities', item?.facilities?.join('\n'))}{multiline('Accessibility features', 'accessibility', item?.accessibility?.join('\n'))}
          {multiline('Room photo URLs', 'photos', item?.photos?.join('\n'), 'Enter one HTTPS URL per line.')}
        </>}
        {(resource === 'rooms' || resource === 'beds') && multiline('Administrative notes', 'notes', item?.notes)}
      </div>
      {resource === 'rooms' && item?.capacity && capacity < item.capacity && <fieldset className="rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-semibold">Select {item.capacity - capacity} beds to retire</legend>
        {listed.isLoading && <p role="status">Loading beds…</p>}
        {listed.isError && <ErrorState message={listed.error.message} />}
        <div className="flex flex-wrap gap-4">
          {listed.data?.items.map(bed => <label key={bed.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={retire.includes(bed.id)} onChange={event => setRetire(values => event.target.checked ? [...values, bed.id] : values.filter(value => value !== bed.id))} />{bed.label}
          </label>)}
        </div>
      </fieldset>}
      {warning && <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><p>{warning}</p><label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={acknowledge} onChange={event => setAcknowledge(event.target.checked)} /> I acknowledge the impact of this status change</label></div>}
      {(error || mutation.error) && <ErrorState message={error || mutation.error?.message || 'Unable to save.'} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Save ' + term}</Button>
        <Button variant="outline" asChild><Link to={redirect()}>Cancel</Link></Button>
        {item && !['ARCHIVED', 'RETIRED'].includes(item.status) && <Modal title={action + ' ' + itemName(item) + '?'} description={resource === 'beds' ? 'Retiring retains the record and reduces room capacity by one.' : 'Archival retains existing records and restricts descendant inventory.'} trigger={<Button variant="outline" type="button">{action} {term}</Button>}>
          {warning && <label className="mb-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={archiveAcknowledged} onChange={event => setArchiveAcknowledged(event.target.checked)} />{warning} I acknowledge the impact.</label>}
          {mutation.error && <ErrorState message={mutation.error.message} />}
          <Button type="button" className="mt-2" disabled={mutation.isPending || (!!protectedBeds && !archiveAcknowledged)} onClick={() => mutation.mutate({ method: 'DELETE', payload: { acknowledgeProtected: archiveAcknowledged } })}>Confirm {action.toLowerCase()}</Button>
        </Modal>}
      </div>
    </form>
  </>
}
const countText = (value: number) => new Intl.NumberFormat('en-IN').format(value)
