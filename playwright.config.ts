import { defineConfig, devices } from '@playwright/test'
import { resolve } from 'node:path'

const qaEnvironment = process.env.QA_ENVIRONMENT === 'isolated' || process.env.QA_ENVIRONMENT === 'disposable'
const disposableRun = process.env.QA_ENVIRONMENT === 'disposable' && Boolean(process.env.QA_TEST_RUN_ID)
const apiOrigin = process.env.QA_API_ORIGIN ?? 'http://127.0.0.1:3011'
const appOrigin = process.env.QA_APP_ORIGIN ?? 'http://127.0.0.1:5175'
const apiPort = process.env.QA_API_PORT ?? '3011'
const webPort = process.env.QA_WEB_PORT ?? '5175'

export default defineConfig({
  testDir: './tests/a11y',
  outputDir: process.env.QA_ARTIFACT_DIR ? resolve(process.env.QA_ARTIFACT_DIR) : 'test-results',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: qaEnvironment ? appOrigin : 'http://127.0.0.1:4173', trace: disposableRun ? 'off' : 'retain-on-failure', ...devices['Desktop Chrome'] },
  webServer: disposableRun ? [
    { command: 'node --import tsx apps/api/src/server.ts', url: `${apiOrigin}/api/health`, reuseExistingServer: false, timeout: 60_000 },
    { command: `npm run build -w @campussync/web && npm run preview -w @campussync/web -- --host 127.0.0.1 --port ${webPort} --strictPort`, url: appOrigin, reuseExistingServer: false, timeout: 180_000 },
  ] : process.env.QA_ENVIRONMENT === 'isolated' ? [
    { command: 'node --env-file=.env.qa --import tsx apps/api/src/server.ts', url: 'http://127.0.0.1:3011/api/health', reuseExistingServer: !process.env.CI, timeout: 60_000 },
    { command: 'npm run build -w @campussync/web && npm run preview -w @campussync/web -- --host 127.0.0.1 --port 5175', url: 'http://127.0.0.1:5175', reuseExistingServer: !process.env.CI, timeout: 180_000 },
  ] : {
    command: 'npm run build -w @campussync/web && npm run preview -w @campussync/web -- --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
