#!/usr/bin/env node
// M10.3 perf lab: production-server measurements, not dev-server guesses.
//
//   node scripts/qa/perf-lab.mjs [baseUrl]
//
// Pass 1 (unthrottled, fresh context): compressed first-load JS per route
// (Resource Timing encodedBodySize of every .js the initial load fetches) and
// the font audit (preload links, same-origin font files, font-display: swap).
// Pass 2 (Slow 4G + 4x CPU per Lighthouse's definition): TTFB, LCP with its
// element, and CLS per route. Budget: LCP < 2500ms; home JS < 150 KB gz.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const argv = process.argv.slice(2);
const BASE = argv.find((a) => !a.startsWith("--")) ?? "http://localhost:3100";
const ROUTES = [
  "/",
  "/daily",
  "/word-connections",
  "/matrix",
  "/sudoku",
  "/logic-grid",
  "/n-back",
  "/reverse-recall",
  "/speed-blitz",
  "/about",
];

let puppeteer = null;
try {
  puppeteer = (
    await import(
      pathToFileURL(
        createRequire(join(process.cwd(), "noop.js")).resolve("puppeteer-core"),
      )
    )
  ).default;
} catch {}
if (!puppeteer) {
  console.error("puppeteer-core is required (devDependency).");
  process.exit(1);
}
const CHROMES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];
const chrome = CHROMES.find((x) => x && existsSync(x));
if (!chrome) {
  console.error("No Chrome executable found (set CHROME_PATH).");
  process.exit(1);
}

const OBSERVERS = () => {
  window.__lcpEntries = [];
  window.__cls = 0;
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__lcpEntries.push(entry);
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.__cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  } catch {}
};

const COLLECT = () => {
  const nav = performance.getEntriesByType("navigation")[0];
  // script entries are the executed hydration scripts plus any <Link>-prefetched
  // scripts; htmlScriptSet isolates the route's own initial <script src> tags.
  const htmlScriptSet = new Set(
    [...document.querySelectorAll("script[src]")].map((s) =>
      new URL(s.src, location.origin).pathname.split("/").pop(),
    ),
  );
  const firstLoadTypes = new Set(["script", "link"]);
  const all = performance
    .getEntriesByType("resource")
    .filter(
      (r) => r.name.endsWith(".js") && new URL(r.name).origin === location.origin,
    );
  const js = all.filter((r) => firstLoadTypes.has(r.initiatorType));
  const initialJs = js.filter((r) =>
    htmlScriptSet.has(new URL(r.name).pathname.split("/").pop()),
  );
  const prefetch = all.filter((r) => !firstLoadTypes.has(r.initiatorType));
  const fonts = performance
    .getEntriesByType("resource")
    .filter((r) => /\.(woff2?|ttf|otf)$/.test(new URL(r.name).pathname));
  const lcp = window.__lcpEntries[window.__lcpEntries.length - 1] ?? null;
  const preloadedFonts = [
    ...document.querySelectorAll('link[rel="preload"][as="font"]'),
  ].map((l) => new URL(l.href).origin === location.origin);
  return {
    ttfb: Math.round(nav.responseStart),
    jsCount: js.length,
    jsCompressed: Math.round(js.reduce((s, r) => s + r.encodedBodySize, 0)),
    jsDecompressed: Math.round(js.reduce((s, r) => s + r.decodedBodySize, 0)),
    initialJsCount: initialJs.length,
    initialJsCompressed: Math.round(
      initialJs.reduce((s, r) => s + r.encodedBodySize, 0),
    ),
    jsByName: js.map((r) => ({
      name: new URL(r.name).pathname.split("/").pop(),
      kb: Math.round(r.encodedBodySize / 10) / 100,
      initiator: r.initiatorType,
    })),
    prefetchCompressed: Math.round(prefetch.reduce((s, r) => s + r.encodedBodySize, 0)),
    prefetchCount: prefetch.length,
    fonts: fonts.map((r) => ({
      origin: new URL(r.name).origin === location.origin ? "same" : "cross",
      file: new URL(r.name).pathname.split("/").pop().slice(0, 40),
    })),
    fontPreloadsAllSameOrigin: preloadedFonts.every(Boolean),
    preloadCount: preloadedFonts.length,
    lcp: lcp
      ? {
          ms: Math.round(lcp.startTime),
          tag: lcp.element?.tagName?.toLowerCase() ?? "?",
          text: (lcp.element?.textContent ?? "").trim().slice(0, 30),
          url: lcp.url ? new URL(lcp.url).pathname.split("/").pop() : "",
        }
      : null,
    cls: Math.round((window.__cls ?? 0) * 1000) / 1000,
  };
};

const PAGE_METRICS = (r) => {
  const lcp = r.lcp
    ? `${r.lcp.ms}ms <${r.lcp.tag}> "${r.lcp.text}"${r.lcp.url ? ` [${r.lcp.url}]` : ""}`
    : "none recorded";
  return [`  TTFB ${r.ttfb}ms`, `  LCP  ${lcp}`, `  CLS  ${r.cls}`];
};

async function freshPage(browser) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  return {
    page,
    close: async () => {
      await context.close();
    },
  };
}

async function main() {
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
  const failures = [];

  // ---------- Pass 1: first-load JS + font audit (unthrottled) ----------
  console.log("== First-load JS (compressed) + font audit ==");
  for (const route of ROUTES) {
    const { page, close } = await freshPage(browser);
    await page.evaluateOnNewDocument(OBSERVERS);
    await page.goto(BASE + route, { waitUntil: "networkidle2", timeout: 90000 });
    await new Promise((r) => setTimeout(r, 800));
    const r = await page.evaluate(COLLECT);
    console.log(`\n${route}`);
    console.log(
      `  JS   ${r.jsCompressed} bytes compressed (${r.jsDecompressed} raw) in ${r.jsCount} files (${r.initialJsCompressed} bytes in ${r.initialJsCount} initial HTML scripts; +${r.prefetchCompressed} bytes fetch prefetch)`,
    );
    for (const f of [...r.jsByName].sort((a, b) => b.kb - a.kb).slice(0, 8)) {
      console.log(`       ${String(f.kb).padStart(6)} KB  [${f.initiator}]  ${f.name}`);
    }
    console.log(
      `  fonts: ${r.fonts.length} files, all same-origin: ${r.fonts.every((f) => f.origin === "same")}, preloads: ${r.preloadCount} (same-origin: ${r.fontPreloadsAllSameOrigin})`,
    );
    for (const f of r.fonts) console.log(`       ${f.origin}  ${f.file}`);
    const swap = await page.evaluate(() => {
      for (const sheet of document.styleSheets) {
        let rules;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of rules) {
          if (rule instanceof CSSFontFaceRule && rule.style.fontDisplay === "swap") {
            return rule.style.fontFamily;
          }
        }
      }
      return null;
    });
    console.log(`  @font-face font-display: swap -> ${swap}`);
    if (route === "/" && r.jsCompressed > 150 * 1024) {
      failures.push(`home JS ${r.jsCompressed} bytes exceeds 150 KB gz budget`);
    }
    await close();
  }

  // ---------- Pass 2: LCP/CLS under Slow 4G + 4x CPU ----------
  console.log(
    "\n== LCP / CLS under Slow 4G (150ms RTT, 1.6Mbps down / 750Kbps up) + 4x CPU ==",
  );
  for (const route of ROUTES) {
    const { page, close } = await freshPage(browser);
    // throttling keys to the page's own CDP session; apply before navigating
    const cdp = await page.createCDPSession();
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.evaluateOnNewDocument(OBSERVERS);
    await page.goto(BASE + route, { waitUntil: "networkidle2", timeout: 180000 });
    await new Promise((r) => setTimeout(r, 1500));
    const r = await page.evaluate(COLLECT);
    console.log(`\n${route}`);
    console.log(...PAGE_METRICS(r));
    if (r.lcp && r.lcp.ms > 2500)
      failures.push(`${route}: LCP ${r.lcp.ms}ms > 2500ms under Slow 4G + 4x CPU`);
    if (r.cls > 0.1) failures.push(`${route}: CLS ${r.cls} > 0.1`);
    await close();
  }

  await browser.close();

  console.log(`\n== Summary: ${failures.length} budget failures ==`);
  for (const f of failures) console.log(`  FAIL ${f}`);
  process.exit(failures.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
