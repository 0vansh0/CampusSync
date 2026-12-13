import './styles.css'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App } from './routes/app'
import './i18n'
import { LanguagePreferenceSync } from './i18n/LanguagePreferenceSync'
import { RealtimeProvider } from './services/realtime'
import { AuthIsolation } from './services/AuthIsolation'

// Vite's build mode is the deployment boundary for the worker. QA runs keep
// NODE_ENV=development for the API, but still build and preview the production
// web app; import.meta.env.PROD follows NODE_ENV and incorrectly tree-shook
// registration from that production bundle.
if (import.meta.env.MODE === 'production' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(error => {
    console.warn('CampusSync offline shell could not be registered.', error)
  })
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <RealtimeProvider><BrowserRouter><LanguagePreferenceSync /><AuthIsolation /><App /></BrowserRouter></RealtimeProvider>
  </QueryClientProvider>,
)
