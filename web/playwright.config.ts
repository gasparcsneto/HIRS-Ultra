import { defineConfig, devices } from '@playwright/test'
import { randomBytes } from 'node:crypto'

const host = 'http://127.0.0.1:3419'
process.env.HIRS_E2E_ACCESS ??= randomBytes(32).toString('hex')

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: host },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit-iphone', use: { ...devices['iPhone 13'] } },
  ],
  webServer: {
    command: 'bash e2e/start-server.sh',
    url: host + '/api/health',
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 4000 },
  },
})
