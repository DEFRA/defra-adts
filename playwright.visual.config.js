import { defineConfig, devices } from '@playwright/test'

const browserDevices = [
  { name: 'chromium', device: devices['Desktop Chrome'] },
  { name: 'firefox', device: devices['Desktop Firefox'] },
  { name: 'webkit', device: devices['Desktop Safari'] }
]

const viewports = [
  { name: 'desktop', viewport: { width: 1365, height: 900 } },
  { name: 'mobile', viewport: { width: 390, height: 844 } }
]

const config = {
  testDir: './tests/e2e/visual',
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [
    ['html', { open: 'never', outputFolder: 'playwright-report/visual' }],
    ['list'],
    ['junit', { outputFile: 'test-results/visual-junit.xml' }]
  ],
  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide'
    }
  },
  use: {
    baseURL: 'http://127.0.0.1:3001',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  projects: browserDevices.flatMap(({ name, device }) =>
    viewports.map(({ name: viewportName, viewport }) => ({
      name: `visual-${name}-${viewportName}`,
      use: {
        ...device,
        viewport
      }
    }))
  ),
  webServer: [
    {
      command: 'node tests/e2e/visual/mocks/backend-server.js',
      url: 'http://127.0.0.1:3201/health',
      reuseExistingServer: false,
      timeout: 30 * 1000,
      env: {
        PORT: '3201'
      }
    },
    {
      command: 'npm run build --prefix services/adts-ui && npm start --prefix services/adts-ui',
      url: 'http://127.0.0.1:3001/',
      reuseExistingServer: false,
      timeout: 60 * 1000,
      env: {
        PORT: '3001',
        NODE_ENV: 'test',
        AUTH_PROVIDER: 'defra-id',
        AUTH_MODE: 'mock',
        SESSION_SECRET: 'visual-test-session-secret-with-at-least-32-characters',
        BACKEND_SERVICE_URL: 'http://127.0.0.1:3201'
      }
    }
  ]
}

export default defineConfig(config)
