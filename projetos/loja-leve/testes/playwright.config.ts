import { defineConfig } from "@playwright/test";

const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./specs",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "node servidor.mjs",
      url: "http://localhost:4173/",
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
    {
      // Como a demonstração pública no ar: painel aberto, só com exemplos
      command: "node servidor.mjs",
      env: { PORTA: "4174", VITRINE: "1" },
      url: "http://localhost:4174/",
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
  ],
  projects: [
    { name: "computador", use: { viewport: { width: 1366, height: 850 } } },
    { name: "celular", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } },
  ],
});
