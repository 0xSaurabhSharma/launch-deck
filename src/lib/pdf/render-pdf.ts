import { existsSync } from "node:fs";
import { chromium, type Browser } from "playwright";

function resolveChromiumExecutable(): string | undefined {
  const candidates = [
    process.env.CHROMIUM_EXECUTABLE_PATH,
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter(Boolean) as string[];

  for (const path of candidates) {
    if (existsSync(path)) return path;
  }
  return undefined;
}

async function launchBrowser(): Promise<Browser> {
  const executablePath = resolveChromiumExecutable();
  return chromium.launch({
    headless: true,
    executablePath,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--font-render-hinting=none",
    ],
  });
}

export async function renderUrlToPdf(url: string): Promise<Buffer> {
  let browser: Browser | null = null;
  try {
    browser = await launchBrowser();
    const context = await browser.newContext({
      viewport: { width: 1240, height: 1754 },
      deviceScaleFactor: 1.5,
    });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: "networkidle", timeout: 45000 });
    await page.emulateMedia({ media: "print" });
    await page.evaluate(() => document.fonts.ready);

    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });

    await context.close();
    return Buffer.from(pdf);
  } finally {
    if (browser) await browser.close();
  }
}

export async function renderHtmlListToPngs(input: {
  items: Array<{ id: string; html: string }>;
  width: number;
  height: number;
}): Promise<Array<{ id: string; buffer: Buffer }>> {
  let browser: Browser | null = null;
  try {
    browser = await launchBrowser();
    const context = await browser.newContext({
      viewport: { width: input.width, height: input.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const results: Array<{ id: string; buffer: Buffer }> = [];

    for (const item of input.items) {
      await page.setContent(item.html, { waitUntil: "load", timeout: 25000 });
      await page.evaluate(() => document.fonts?.ready);
      const buf = await page.screenshot({
        type: "png",
        fullPage: false,
      });
      results.push({ id: item.id, buffer: Buffer.from(buf) });
    }

    await context.close();
    return results;
  } finally {
    if (browser) await browser.close();
  }
}
