import { defineConfig } from '@playwright/test';

const ci = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: ci ? 2 : 4,
  timeout: 45_000,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4322',
    // Locally the tests use the installed browser and the real graphics card.
    channel: ci ? undefined : 'msedge',
    launchOptions: { args: ci ? ['--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'npm run build && npx astro preview --port 4322', port: 4322, reuseExistingServer: !ci, timeout: 120_000 },
});
