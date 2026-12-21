import { defineConfig } from '@playwright/test';

const port = Number(process.env.PORT ?? 3000);
const backend = Number(process.env.BACKEND_PORT ?? 3001);
const baseURL = 'http://localhost:' + port;
const database = new URL(process.env.DATABASE_URL ?? 'postgresql://localhost');
if (!/^manage_test_[a-f0-9]{32}$/.test(database.searchParams.get('schema') ?? '')) {
  throw new Error('请从根目录运行 pnpm test:e2e，自动分配独立测试库。');
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  reporter: 'list',
  use: {
    baseURL,
    locale: 'zh-CN',
    viewport: { width: 1440, height: 900 },
    contextOptions: { reducedMotion: 'reduce' },
    launchOptions: { timeout: 30_000 },
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', testIgnore: '**/api.spec.ts', use: { browserName: 'webkit' } },
    { name: 'firefox', testIgnore: '**/api.spec.ts', use: { browserName: 'firefox' } },
  ],
  webServer: [
    { command: 'pnpm --filter backend start', port: backend, reuseExistingServer: false },
    {
      command: 'pnpm exec next start -H localhost -p ' + port,
      url: baseURL + '/login',
      reuseExistingServer: false,
    },
  ],
});
