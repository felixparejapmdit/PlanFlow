import { defineConfig, devices } from '@playwright/test'

// These tests run on the finished build, because the offline copy and the privacy rule only exist there.
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.browser.ts',
  forbidOnly: Boolean(process.env.CI),
  timeout: 120_000, // computers without a graphics card draw the 3D view slowly
  expect: { timeout: 15_000 },
  use: { baseURL: 'http://localhost:4173/PlanFlow/', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run build && npm run preview -- --strictPort',
    url: 'http://localhost:4173/PlanFlow/',
  },
  projects: [
    { name: 'computer, Chrome', use: devices['Desktop Chrome'] },
    { name: 'iPhone, Safari', use: devices['iPhone 15'] },
  ],
})
