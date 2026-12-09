import { Route, Routes, useParams } from 'react-router-dom'
import { PublicNotice } from '@/features/auth/public'
import { AdminBookings, AdminDetail, AdminOverview } from './admin'
import { Wizard } from './wizard'
import { AdminGroups } from './groups-admin'
import ArrivalAdmin from './arrival-admin'

function EditWizard() {
  const { id } = useParams()
  return <Wizard eventId={id} />
}

export default function AdminImmersionRoutes() {
  return <Routes>
    <Route index element={<AdminOverview />} />
    <Route path="groups" element={<AdminGroups />} />
    <Route path="bookings" element={<AdminBookings />} />
    <Route path="arrival" element={<ArrivalAdmin />} />
    <Route path="new" element={<Wizard />} />
    <Route path=":id/edit" element={<EditWizard />} />
    <Route path=":id/:tab?" element={<AdminDetail />} />
    <Route path="*" element={<PublicNotice />} />
  </Routes>
}
