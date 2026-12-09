import '@fontsource-variable/inter'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App } from './routes/app'
import './i18n'
import { LanguagePreferenceSync } from './i18n/LanguagePreferenceSync'
import { RealtimeProvider } from './services/realtime'
import { AuthIsolation } from './services/AuthIsolation'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(error => {
      console.warn('CampusSync offline shell could not be registered.', error)
    })
  }, { once: true })
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <RealtimeProvider><BrowserRouter><LanguagePreferenceSync /><AuthIsolation /><App /></BrowserRouter></RealtimeProvider>
  </QueryClientProvider>,
)
