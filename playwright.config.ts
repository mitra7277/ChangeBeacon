import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 105_000,
  expect: { timeout: 10_000 },
  workers: 1
})
