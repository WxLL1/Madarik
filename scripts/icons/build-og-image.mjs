#!/usr/bin/env node
/**
 * Regenerates `public/opengraph-image.png` (1200x630) with Madarik's full-platform
 * brand identity (moon-sand surface, indigo orbit mark, 4 sunset difficulty tiles,
 * and verbatim PRD §2 platform description) using headless Chrome and bundled
 * IBM Plex Sans Arabic fonts.
 */
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const OUTPUT_PATH = join(ROOT, "public", "opengraph-image.png");
const FONT_REGULAR_PATH = join(
  ROOT,
  "lib",
  "og",
  "fonts",
  "IBMPlexSansArabic-Regular.ttf",
);
const FONT_BOLD_PATH = join(ROOT, "lib", "og", "fonts", "IBMPlexSansArabic-Bold.ttf");

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

async function loadPuppeteer() {
  const requireFromRoot = createRequire(join(ROOT, "noop.js"));
  const resolved = requireFromRoot.resolve("puppeteer-core");
  return (await import(pathToFileURL(resolved).href)).default;
}

function findChromeExecutable() {
  const executable = CHROME_PATHS.find(
    (candidate) => candidate && existsSync(candidate),
  );
  if (!executable) {
    throw new Error("No Chrome executable found (set CHROME_PATH).");
  }
  return executable;
}

async function main() {
  const regularBase64 = readFileSync(FONT_REGULAR_PATH).toString("base64");
  const boldBase64 = readFileSync(FONT_BOLD_PATH).toString("base64");
  const puppeteer = await loadPuppeteer();
  const browser = await puppeteer.launch({
    executablePath: findChromeExecutable(),
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });

    const html = `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <style>
      @font-face {
        font-family: "IBM Plex Sans Arabic";
        src: url("data:font/ttf;base64,${regularBase64}") format("truetype");
        font-weight: 400;
        font-style: normal;
      }
      @font-face {
        font-family: "IBM Plex Sans Arabic";
        src: url("data:font/ttf;base64,${boldBase64}") format("truetype");
        font-weight: 700;
        font-style: normal;
      }
      * {
        box-sizing: border-box;
      }
      html, body {
        margin: 0;
        padding: 0;
        width: 1200px;
        height: 630px;
        overflow: hidden;
        background: #fbfaf6;
        color: #27293b;
        font-family: "IBM Plex Sans Arabic", system-ui, sans-serif;
      }
      .frame {
        position: relative;
        width: 1200px;
        height: 630px;
        padding: 56px 64px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        background:
          radial-gradient(circle at 14% 18%, rgba(62, 71, 131, 0.08), transparent 46%),
          radial-gradient(circle at 86% 84%, rgba(226, 185, 59, 0.14), transparent 42%),
          #fbfaf6;
      }
      .top-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .brand-lockup {
        display: flex;
        align-items: center;
        gap: 16px;
      }
      .brand-name {
        font-size: 40px;
        font-weight: 700;
        color: #27293b;
        line-height: 1.2;
      }
      .tiles {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .tile {
        width: 54px;
        height: 54px;
        border-radius: 14px;
        box-shadow: 0 6px 18px rgba(39, 41, 59, 0.08);
      }
      .hero-card {
        display: flex;
        flex-direction: column;
        gap: 20px;
        padding: 44px 48px;
        border-radius: 24px;
        background: #ffffff;
        border: 2px solid #e7e5dc;
        box-shadow: 0 18px 40px rgba(39, 41, 59, 0.05);
      }
      .headline {
        margin: 0;
        font-size: 48px;
        font-weight: 700;
        line-height: 1.5;
        color: #27293b;
      }
      .subline {
        margin: 0;
        font-size: 27px;
        font-weight: 400;
        line-height: 1.6;
        color: #4f5268;
      }
      .pills {
        display: flex;
        align-items: center;
        gap: 14px;
        flex-wrap: nowrap;
      }
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 10px 22px;
        border-radius: 999px;
        font-size: 21px;
        font-weight: 700;
        line-height: 1.4;
        white-space: nowrap;
        border: 1.5px solid rgba(62, 71, 131, 0.22);
        background: rgba(62, 71, 131, 0.07);
        color: #3e4783;
      }
      .pill-neutral {
        border-color: #e4e2d8;
        background: #f5f3ec;
        color: #27293b;
      }
    </style>
  </head>
  <body>
    <div class="frame">
      <div class="top-bar">
        <div class="brand-lockup">
          <svg width="56" height="56" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="12" cy="12" r="8.5" stroke="#3e4783" stroke-width="2.5" />
            <circle cx="12" cy="3.5" r="3.2" fill="#3e4783" />
          </svg>
          <span class="brand-name">مدارك</span>
        </div>

        <div class="tiles">
          <div class="tile" style="background: #e2b93b;"></div>
          <div class="tile" style="background: #1f845a;"></div>
          <div class="tile" style="background: #1d6ec2;"></div>
          <div class="tile" style="background: #843ec4;"></div>
        </div>
      </div>

      <div class="hero-card">
        <h1 class="headline">مدارك منصّة عربية مجانية للتحدّي الذهني اليومي القصير</h1>
        <p class="subline">تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى</p>
      </div>

      <div class="pills">
        <span class="pill">لغز اليوم · <bdi>6</bdi> مراحل</span>
        <span class="pill">التحدّي السريع · <bdi>90</bdi> ثانية</span>
        <span class="pill pill-neutral"><bdi>6</bdi> تحدّيات ذهنية متاحة دائمًا</span>
      </div>
    </div>
  </body>
</html>`;

    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: OUTPUT_PATH, type: "png" });
    console.log(`Wrote ${OUTPUT_PATH}`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
