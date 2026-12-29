import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:4317', viewport: { width: 1440, height: 960 } },
  globalSetup: './tests/setup.ts',
})
