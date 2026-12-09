import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/a11y',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: { baseURL: process.env.QA_ENVIRONMENT === 'isolated' ? 'http://127.0.0.1:5175' : 'http://127.0.0.1:4173', trace: 'retain-on-failure', ...devices['Desktop Chrome'] },
  webServer: process.env.QA_ENVIRONMENT === 'isolated' ? [
    { command: 'node --env-file=.env.qa --import tsx apps/api/src/server.ts', url: 'http://127.0.0.1:3011/api/health', reuseExistingServer: !process.env.CI, timeout: 60_000 },
    { command: 'npm run build -w @campussync/web && npm run preview -w @campussync/web -- --host 127.0.0.1 --port 5175', url: 'http://127.0.0.1:5175', reuseExistingServer: !process.env.CI, timeout: 180_000 },
  ] : {
    command: 'npm run build -w @campussync/web && npm run preview -w @campussync/web -- --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
