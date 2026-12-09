import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ErrorState, Loading } from '@/components/ui/surfaces'
import { getData, useSession } from '@/services/api'

type Health = {
  checkedAt: string
  integrations: Array<{ id: string; name: string; status: 'OPERATIONAL'|'NOT_CONFIGURED'|'UNKNOWN'|'DEGRADED'|'UNAVAILABLE'; detail: string }>
  queue: { counts: Array<{ channel: string; status: string; count: number }>; oldestPendingAt: string | null }
}

export default function IntegrationsHealth() {
  const { t } = useTranslation()
  const userId = useSession(state => state.session?.user.id)
  const query = useQuery({ queryKey: ['admin-integration-health', userId], queryFn: ({ signal }) => getData<Health>('/admin/integrations/health', signal), refetchOnWindowFocus: true })
  const statusLabel = (status: Health['integrations'][number]['status']) => t(`integrationHealth.status.${status}`)
  return <main className="space-y-5">
    <header><h1 className="text-2xl font-semibold">{t('integrationHealth.title')}</h1><p className="mt-1 text-sm text-slate-600">{t('integrationHealth.description')}</p></header>
    {query.isPending && <Loading />}
    {query.isError && <ErrorState message={query.error.message} retry={() => void query.refetch()} />}
    {query.data && <>
      <p className="text-xs text-slate-500">{t('integrationHealth.checkedAt', { time: new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(query.data.checkedAt)) })}</p>
      <section aria-label={t('integrationHealth.integrations')} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{query.data.integrations.map(item => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{item.name}</h2><span className="rounded-full border border-slate-300 px-2.5 py-1 text-xs font-semibold">{statusLabel(item.status)}</span></div>
        <p className="mt-2 text-sm leading-5 text-slate-600">{item.detail}</p>
      </article>)}</section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">{t('integrationHealth.queue')}</h2><p className="mt-1 text-sm text-slate-600">{t('integrationHealth.queueDescription')}</p>
        {query.data.queue.counts.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[32rem] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th scope="col" className="py-2 pr-4">{t('integrationHealth.channel')}</th><th scope="col" className="py-2 pr-4">{t('integrationHealth.deliveryState')}</th><th scope="col" className="py-2">{t('integrationHealth.count')}</th></tr></thead><tbody>{query.data.queue.counts.map(item => <tr key={`${item.channel}:${item.status}`} className="border-b border-slate-100"><td className="py-2 pr-4">{item.channel}</td><td className="py-2 pr-4">{item.status}</td><td className="py-2 tabular-nums">{item.count}</td></tr>)}</tbody></table></div> : <p className="mt-4 text-sm text-slate-600">{t('integrationHealth.noDeliveries')}</p>}
        <p className="mt-3 text-xs text-slate-500">{t('integrationHealth.oldestPending', { time: query.data.queue.oldestPendingAt ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(query.data.queue.oldestPendingAt)) : t('integrationHealth.none') })}</p>
      </section>
    </>}
  </main>
}
