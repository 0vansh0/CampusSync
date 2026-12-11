import { useState, type FormEvent } from 'react'
import { authorized } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/surfaces'

type Recovery = { status: 'COMMITTED' | 'NOT_COMMITTED'; operation?: string; reference?: string; committedAt?: string | null }

export default function SupervisorOperationRecovery() {
  const [key, setKey] = useState('')
  const [counterId, setCounterId] = useState('')
  const [result, setResult] = useState<Recovery | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setPending(true); setError(''); setResult(null)
    try {
      const response = await authorized<Recovery>(`/immersion/admin/gate/operations/${encodeURIComponent(key.trim())}?counterId=${encodeURIComponent(counterId.trim())}`)
      setResult(response)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Operation status could not be retrieved.') }
    finally { setPending(false) }
  }
  return <section className="space-y-5">
    <header><h1 className="text-2xl font-semibold tracking-tight">Supervisor operation recovery</h1><p className="mt-2 max-w-2xl text-sm text-slate-600">Use the opaque operation ID and counter ID from an interrupted staff device record. This checks the committed server result without replaying the physical operation.</p></header>
    <Card className="p-5"><form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
      <label className="space-y-1.5 text-sm font-medium">Operation ID<input required pattern="[0-9a-fA-F-]{36}" value={key} onChange={event => setKey(event.target.value)} className="block min-h-11 w-full rounded-xl border border-slate-200 px-3 font-normal" autoComplete="off" /></label>
      <label className="space-y-1.5 text-sm font-medium">Counter ID<input required value={counterId} onChange={event => setCounterId(event.target.value)} className="block min-h-11 w-full rounded-xl border border-slate-200 px-3 font-normal" autoComplete="off" /></label>
      <div className="sm:col-span-2"><Button type="submit" disabled={pending}>{pending ? 'Checking…' : 'Check authoritative result'}</Button></div>
    </form>{error && <p role="alert" className="mt-4 text-sm text-rose-800">{error}</p>}{result && <div role="status" className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4"><h2 className="font-semibold">{result.status === 'COMMITTED' ? 'Server confirmed a committed operation' : 'No committed operation found'}</h2>{result.operation && <p className="mt-1 text-sm">{result.operation}{result.reference ? ` · ${result.reference}` : ''}</p>}{result.committedAt && <p className="mt-1 text-xs text-slate-600">Committed {new Date(result.committedAt).toLocaleString()}</p>}<p className="mt-2 text-xs text-slate-600">An absent result is not permission to replay offline work. Verify the student, reservation, room and physical state in the authorized operational workflow.</p></div>}</Card>
  </section>
}
