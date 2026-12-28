import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:8099', screenshot: 'only-on-failure' },
  webServer: {
    command: 'npx expo export --platform web --output-dir dist && npx expo serve dist --port 8099',
    url: 'http://localhost:8099',
    timeout: 240_000,
    reuseExistingServer: true,
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } } },
  ],
});
