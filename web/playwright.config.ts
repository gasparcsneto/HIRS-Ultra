import { defineConfig, devices } from '@playwright/test'

const host = 'http://127.0.0.1:3419'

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
    url: host + '/api/foundation',
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 4000 },
  },
})
