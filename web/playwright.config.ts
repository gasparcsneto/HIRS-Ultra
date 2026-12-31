import { defineConfig, devices } from '@playwright/test'
import { randomBytes } from 'node:crypto'

const desktopHost = 'http://127.0.0.1:3419'
const mobileHost = 'http://127.0.0.1:3420'
const singleServer = process.env.HIRS_E2E_SINGLE_SERVER === '1'
process.env.HIRS_E2E_ACCESS ??= randomBytes(32).toString('hex')

export default defineConfig({
  testDir: './e2e',
  workers: singleServer ? 1 : 2,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: desktopHost },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], baseURL: desktopHost } },
    { name: 'webkit-iphone', use: { ...devices['iPhone 13'], baseURL: singleServer ? desktopHost : mobileHost } },
  ],
  webServer: singleServer
    ? [
        {
          command: 'HIRS_PORT=3419 bash e2e/start-server.sh',
          url: desktopHost + '/api/health',
          reuseExistingServer: false,
          gracefulShutdown: { signal: 'SIGTERM', timeout: 4000 },
        },
      ]
    : [
        {
          command: 'HIRS_PORT=3419 bash e2e/start-server.sh',
          url: desktopHost + '/api/health',
          reuseExistingServer: false,
          gracefulShutdown: { signal: 'SIGTERM', timeout: 4000 },
        },
        {
          command: 'HIRS_PORT=3420 bash e2e/start-server.sh',
          url: mobileHost + '/api/health',
          reuseExistingServer: false,
          gracefulShutdown: { signal: 'SIGTERM', timeout: 4000 },
        },
      ],
})
