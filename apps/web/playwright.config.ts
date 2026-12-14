import { defineConfig, devices } from '@playwright/test';

const COMPACT_SPEC = /pomodoro-compact-accessibility\.spec\.ts/;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      // 휴대폰 전용 흐름은 compact-mobile에서 실행한다
      testIgnore: COMPACT_SPEC,
      use: {
        ...devices['Desktop Chrome'],
        // 홈은 너비 1200 이상이라 데스크톱이고, 방은 너비 1080 이상이라 데스크톱이다.
        viewport: { width: 1440, height: 900 },
        channel: 'chrome',
      },
    },
    {
      // 폰 화면(너비 870 미만, iPhone 15)
      name: 'compact-mobile',
      testMatch: COMPACT_SPEC,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 393, height: 852 },
        channel: 'chrome',
      },
    },
    {
      // 중간 화면은 데스크톱 방과 같은 접근성 흐름을 검증한다
      name: 'compact-tablet',
      testMatch: /pomodoro-accessibility\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1024, height: 1366 },
        channel: 'chrome',
      },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
