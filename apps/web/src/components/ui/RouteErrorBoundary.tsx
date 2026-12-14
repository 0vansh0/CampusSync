import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from './button'
import { reportPilotClientError } from '@/services/api'

type Props = { children: ReactNode; title: string; message: string; retryLabel: string }
type State = { error: Error | null }

/** Keeps a rendering failure within the current route and offers a local retry. */
export class RouteErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State { return { error } }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Deliberately do not log error details here; they can contain private route data.
    reportPilotClientError()
  }

  render() {
    if (this.state.error) return <main className="mx-auto max-w-2xl p-6" aria-labelledby="route-error-title">
      <h1 id="route-error-title" className="mb-3 text-xl font-semibold">{this.props.title}</h1>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5" role="alert">
        <p className="text-sm text-foreground">{this.props.message}</p>
        <Button variant="outline" onClick={() => this.setState({ error: null })}>{this.props.retryLabel}</Button>
      </section>
    </main>
    return this.props.children
  }
}
