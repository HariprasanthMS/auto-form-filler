import { defineConfig } from '@playwright/test';
import path from 'path';

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  retries: 0,
  reporter: 'list',
  use: {
    // Headed mode so we can see what's happening – set to false for CI
    headless: false,
    viewport: { width: 1280, height: 800 },
    // Path to the compiled test-bundle so tests can add it as a script tag
    baseURL: `file://${path.resolve('dist')}`,
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
});
