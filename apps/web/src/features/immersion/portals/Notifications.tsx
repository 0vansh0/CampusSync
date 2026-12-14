import { useState } from "react";

import { Button } from "@/components/ui/button";

import { ErrorState } from "@/components/ui/surfaces";

import { Data, Heading, LinkButton, Nothing, Pager, time, useSave, Page } from "../common";



type Notice = { id: string; eventId: string; title: string; body: string; readAt: string | null; createdAt: string }

export function Notifications() {
  const [page,setPage] = useState(1)
  const [filter,setFilter] = useState<'all'|'unread'>('all')
  const save = useSave()
  const path = '/student/notifications?page=' + page + (filter === 'unread' ? '&unreadOnly=true' : '')
  return <>
    <Heading title="Notifications" detail="Campus registration, schedule and accommodation updates." back="/student/immersions" />
    {save.error && <ErrorState message={save.error.message} />}
    <Data<Page<Notice> & { unread: number }> path={path} render={data => <>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-600" aria-live="polite">{data.unread} unread</p><div className="flex items-center gap-2"><div className="flex rounded-full bg-slate-100 p-1" role="group" aria-label="Filter notifications">{(['all','unread'] as const).map(value=><button key={value} type="button" aria-pressed={filter===value} onClick={()=>{setFilter(value);setPage(1)}} className={'rounded-full px-3 py-1.5 text-xs font-medium '+(filter===value?'bg-white text-slate-900 shadow-sm':'text-slate-600')}>{value==='all'?'All':'Unread'}</button>)}</div>{data.unread>0&&<Button type="button" variant="outline" disabled={save.isPending} onClick={()=>save.mutate({path:'/student/notifications/read-all',method:'POST'})}>Mark all read</Button>}</div></div>
      {data.items.length ? <ul className="divide-y divide-border rounded-xl border border-border bg-white px-5">{data.items.map(notice =>
        <li key={notice.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
          <div className="min-w-0"><h2 className="font-semibold">{notice.title}</h2><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{notice.body}</p>
            <p className="mt-1 text-xs text-slate-600">{time(notice.createdAt)}</p></div>
          <div className="flex flex-wrap gap-1"><LinkButton to={'/student/immersions/' + notice.eventId}>View immersion</LinkButton>
            <Button type="button" variant="ghost" onClick={() => save.mutate({ path: '/student/notifications/' + notice.id, method: 'PATCH', data: { read: !notice.readAt } })}>{notice.readAt ? 'Mark unread' : 'Mark read'}</Button></div>
        </li>)}</ul> : <Nothing text="There are no notifications yet." />}
      <Pager {...data} onChange={setPage} />
    </>} />
  </>
}
