import * as Dialog from '@radix-ui/react-dialog'
import { AlertCircle, Inbox, X } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/services/utils'
import { Button } from './button'

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn('rounded-xl border border-border bg-card shadow-xs', className)} {...props} />
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{children}</span>
}

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn('min-h-11 w-full rounded-lg border border-border bg-input px-3 text-sm placeholder:text-slate-500', className)} {...props} />
}

export function Table({ columns, children }: { columns: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-surface" tabIndex={0} role="region" aria-label="Scrollable data table">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-slate-50 text-slate-600">
          <tr>{columns.map(column => <th key={column} scope="col" className="px-5 py-3 font-semibold whitespace-nowrap">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 [&_td]:px-5 [&_td]:py-3.5">{children}</tbody>
      </table>
    </div>
  )
}

export function Loading() {
  return <div role="status" className="grid gap-4 sm:grid-cols-2"><span className="sr-only">Loading</span>{[0, 1].map(key => <div key={key} className="h-28 rounded-xl border border-border bg-slate-100" />)}</div>
}

export function Empty({ children }: { children: ReactNode }) {
  return <Card className="flex items-center gap-3 p-6 text-sm text-slate-600"><Inbox size={18} aria-hidden="true" />{children}</Card>
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
    <div role="alert" className="flex items-center gap-2 text-sm font-medium text-error"><AlertCircle size={18} aria-hidden="true" />{message}</div>
    {retry && <Button variant="outline" onClick={retry}>Try again</Button>}
  </Card>
}

export function Modal({ trigger, title, description, children }: { trigger: ReactNode; title: string; description: string; children: ReactNode }) {
  return <Dialog.Root>
    <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-30 bg-slate-950/55" />
      <Dialog.Content className="fixed top-1/2 left-1/2 z-40 w-[min(92vw,28rem)] -translate-1/2 rounded-xl bg-white p-6 shadow-xl">
        <Dialog.Title className="pr-8 text-lg font-semibold">{title}</Dialog.Title>
        <Dialog.Description className="mt-2 text-sm text-slate-600">{description}</Dialog.Description>
        <Dialog.Close asChild><Button variant="ghost" className="absolute top-3 right-3 px-2.5" aria-label="Close"><X /></Button></Dialog.Close>
        <div className="mt-4">{children}</div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
