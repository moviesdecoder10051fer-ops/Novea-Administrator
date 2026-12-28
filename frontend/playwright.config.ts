import fs from "fs";
import { defineConfig } from "@playwright/test";

const linuxPath =
  "/home/loosifer/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell";
const winPath = process.env.LOCALAPPDATA
  ? `${process.env.LOCALAPPDATA}\\ms-playwright\\chromium_headless_shell-1234\\chrome-headless-shell-win64\\chrome-headless-shell.exe`
  : "";
const resolvedExecutable =
  process.env.PLAYWRIGHT_EXECUTABLE_PATH ||
  (fs.existsSync(linuxPath) ? linuxPath : winPath && fs.existsSync(winPath) ? winPath : undefined);

export default defineConfig({
  testDir: "./tests",
  timeout: 60000,
  retries: 0,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000",
    headless: true,
    launchOptions: {
      ...(resolvedExecutable ? { executablePath: resolvedExecutable } : {}),
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    },
    acceptDownloads: true,
  },
});
