import { Route, Routes, useParams } from 'react-router-dom'
import { PublicNotice } from '@/features/auth/public'
import { Generator, Importer } from './bulk'
import { Explorer } from './explorer'
import { History, Restrictions } from './history'
import { Heading, Menu, Nothing, Result, type Item, type Page, type Resource } from './inventory'
import { Editor, ItemDetail, Manage } from './manage'
import { HostelDetails, HostelIndex } from './overview'

function Hostel({ view }: { view: 'detail' | 'edit' | 'explorer' | 'maintenance' | 'activity' }) {
  const { hostelId } = useParams()
  if (!hostelId) return <PublicNotice />
  return <><Menu hostelId={hostelId} />
    {view === 'detail' && <HostelDetails hostelId={hostelId} />}
    {view === 'edit' && <Editor resource="hostels" hostelId={hostelId} id={hostelId} />}
    {view === 'explorer' && <Explorer hostelId={hostelId} />}
    {view === 'maintenance' && <Restrictions key={hostelId} hostelId={hostelId} />}
    {view === 'activity' && <History hostelId={hostelId} />}
  </>
}

function Records({ resource, view }: { resource: Resource; view: 'list' | 'new' | 'detail' | 'edit' }) {
  const { hostelId, itemId } = useParams()
  if (!hostelId) return <PublicNotice />
  return <><Menu hostelId={hostelId} />
    {view === 'list' && <Manage key={resource} hostelId={hostelId} resource={resource} />}
    {(view === 'new' || view === 'edit') && <Editor hostelId={hostelId} resource={resource} id={itemId} />}
    {view === 'detail' && itemId && <ItemDetail hostelId={hostelId} resource={resource} id={itemId} />}
  </>
}

export default function InventoryRoutes() {
  return <Routes>
    <Route index element={<HostelIndex />} />
    <Route path="new" element={<Editor resource="hostels" />} />
    <Route path="generate" element={<Generator />} />
    <Route path="import" element={<Importer />} />
    <Route path="imports" element={<History imports />} />
    <Route path="activity" element={<History />} />
    <Route path="maintenance" element={<Restrictions />} />
    <Route path=":hostelId" element={<Hostel view="detail" />} />
    <Route path=":hostelId/edit" element={<Hostel view="edit" />} />
    <Route path=":hostelId/explorer" element={<Hostel view="explorer" />} />
    <Route path=":hostelId/maintenance" element={<Hostel view="maintenance" />} />
    <Route path=":hostelId/activity" element={<Hostel view="activity" />} />
    {(['blocks', 'floors', 'rooms', 'beds'] as const).flatMap(resource => ([
      ['list', ''], ['new', '/new'], ['detail', '/:itemId'], ['edit', '/:itemId/edit'],
    ] as const).map(([view, suffix]) => <Route key={resource + suffix} path={':hostelId/' + resource + suffix} element={<Records resource={resource} view={view} />} />))}
    <Route path="*" element={<PublicNotice />} />
  </Routes>
}

export function StaffInventory({ maintenance = false }: { maintenance?: boolean }) {
  return <Result<Page<Item>> path="/hostels?limit=1">{data => {
    const hostel = data.items[0]
    if (!hostel) return <><Heading title="Assigned hostel" /><Nothing text="Your staff account has no hostel assignment." /></>
    return maintenance ? <Restrictions staff hostelId={hostel.id} /> : <Explorer staff hostelId={hostel.id} />
  }}</Result>
}
