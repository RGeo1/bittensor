import { defineConfig } from '@playwright/test'
const host = 'http://127.0.0.1:'
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  timeout: 95000,
  expect: { timeout: 7500 },
  use: {
    baseURL: host + '5194',
    channel: process.env.TAO_BROWSER || 'chrome',
    screenshot: 'only-on-failure',
    viewport: { width: 1280, height: 720 },
  },
  webServer: [
    {
      command: 'npm run dev -- --mode preview --port 5194',
      url: host + '5194',
      env: { VITE_DEMO_MODE: 'preview' },
    },
    { command: 'npm run dev -- --port 5195', url: host + '5195', env: { VITE_DEMO_MODE: 'live' } },
  ],
})
