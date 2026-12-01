// fhss-synced-file

import { defineConfig, devices } from '@playwright/test';

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e/playwright/test-results',
  fullyParallel: false,
  timeout: 15_000,
  expect: {
    timeout: 5_000,
  },
  webServer: {
    command: 'npm run start:e2e',
    url: 'http://localhost:42323',
    reuseExistingServer: false,
  },
  use: {
    baseURL: 'http://localhost:42323',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
    },
    {
      name: 'setup',
      testMatch: /global\.setup\.ts/,
    },
  ],
});
