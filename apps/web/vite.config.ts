import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { visualizer } from 'rollup-plugin-visualizer'

const root = fileURLToPath(new URL('.', import.meta.url))
const localDemoCredentialPlugin = (enabled: boolean, password: string): Plugin => ({
  name: 'campussync-local-demo-credential',
  enforce: 'pre',
  transform(source, id) {
    if (!enabled || !id.replaceAll('\\', '/').endsWith('/features/auth/public.tsx')) return null
    // Replace the complete TypeScript string literal. Replacing only the
    // token leaves JSON's double quotes inside the original single quotes,
    // so the browser submits a password with literal quote characters.
    return source.replaceAll("'__CAMPUS_DEMO_PASSWORD__'", JSON.stringify(password))
  },
})

export default defineConfig(({ command, isPreview, mode }) => {
  const isLocalDevServer = command === 'serve' && !isPreview
  const envFile = resolve(root, '../../.env')
  const env = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {}
  const apiTarget = process.env.VITE_API_PROXY_TARGET ?? ('http://127.0.0.1:' + (process.env.PORT ?? env.PORT ?? '3001'))
  const proxy = { '/api': apiTarget, '/socket.io': { target: apiTarget, ws: true } }
  const devHeaders = isLocalDevServer ? {
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:* https: wss:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  } : undefined
  return {
    plugins: [
      localDemoCredentialPlugin(isLocalDevServer, isLocalDevServer ? (process.env.DEMO_PASSWORD || env.DEMO_PASSWORD || '') : ''),
      react(), tailwind(),
      ...(mode === 'analyze' ? [visualizer({ filename: resolve(root, 'dist/bundle-analysis.html'), open: false, gzipSize: true, brotliSize: true, template: 'treemap' })] : []),
    ],
    resolve: { alias: { '@': resolve(root, 'src') } },
    // Let Vite advance to the next free port when a previous local dev server
    // is still running. The API accepts localhost dev origins on the chosen port.
    server: { host: 'localhost', port: 5173, strictPort: false, proxy, headers: devHeaders },
    preview: { host: 'localhost', port: 5173, strictPort: true, proxy },
  }
})
