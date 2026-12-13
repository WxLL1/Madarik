#!/usr/bin/env node
// M10.1/M10.2 QA sweep: mobile-width RTL overflow, live flows, toasts, matrix
// play to game over and 6x6, keyboard-only play, touch targets, labels, and
// reduced motion, against a running dev server.
//
//   node scripts/qa/mobile-rtl-sweep.mjs [baseUrl] [--screens <dir>]
//
// Static pass: every route x every device width (320/360/375/390/412, iOS
// Safari and Android Chrome user agents): document- and element-level
// horizontal overflow plus console errors.
// Interactive pass at 360px in fresh (isolated-storage) contexts:
// /daily play (wrong submit -> one-away, mistake counter, correct group,
// shuffle), /daily won result with clipboard success/error toasts, /matrix
// reveal->input->game over and a correct run to 6x6, keyboard-only play,
// touch-target and accessible-name audits, and a prefers-reduced-motion pass.
import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

const argv = process.argv.slice(2);
const flag = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d;
};
const positional = argv.filter(
  (a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--")),
);
const BASE = positional[0] ?? "http://localhost:3000";
const SCREENS = resolve(flag("screens", join(HERE, "..", "..", ".next", "qa-screens")));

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

const IOS_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const DEVICES = [
  { id: "ios-320", ua: IOS_UA, width: 320, height: 568, dpr: 2 },
  { id: "ios-375", ua: IOS_UA, width: 375, height: 667, dpr: 2 },
  { id: "ios-390", ua: IOS_UA, width: 390, height: 844, dpr: 3 },
  { id: "android-320", ua: ANDROID_UA, width: 320, height: 640, dpr: 2 },
  { id: "android-360", ua: ANDROID_UA, width: 360, height: 740, dpr: 3 },
  { id: "android-412", ua: ANDROID_UA, width: 412, height: 915, dpr: 2.625 },
];
const MOBILE_360 = DEVICES[4];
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
  "/roots",
  "/leagues",
  "/about",
  "/signin",
  "/signup",
  "/offline",
];

const findings = [];
const note = (kind, where, detail) => {
  findings.push({ kind, where, detail });
  console.log(`  [${kind}] ${where}: ${detail}`);
};

async function newPage(browser, device) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({
    width: device.width,
    height: device.height,
    deviceScaleFactor: device.dpr,
    isMobile: true,
    hasTouch: true,
  });
  await page.setUserAgent(device.ua);
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    // The IP rate limiter answering POST /api/events with 429 is by design;
    // the analytics sender is fire-and-forget and swallows it (task 9.4).
    if (text.includes("429")) return;
    errors.push(`console: ${text}`);
  });
  return {
    page,
    errors,
    close: async () => {
      await context.close();
    },
  };
}

const OVERFLOW_SCAN = () => {
  const vw = document.documentElement.clientWidth;
  const bad = [];
  const doc = document.scrollingElement;
  const docOverflow = doc.scrollWidth - vw;
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest(".sr-only")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") continue;
    if (r.right > vw + 1 || r.left < -1) {
      bad.push({
        tag: el.tagName.toLowerCase(),
        cls: String(el.className).slice(0, 60),
        text: (el.textContent ?? "").trim().slice(0, 24),
        left: Math.round(r.left),
        right: Math.round(r.right),
        vw,
      });
    }
  }
  return { docOverflow, vw, offenders: bad.slice(0, 12), total: bad.length };
};

async function auditOverflow(page, where) {
  const scan = await page.evaluate(OVERFLOW_SCAN);
  if (scan.docOverflow > 1) {
    note(
      "FAIL",
      where,
      `document scrollWidth ${scan.docOverflow}px beyond ${scan.vw}vw`,
    );
  }
  for (const o of scan.offenders) {
    note(
      "WARN",
      where,
      `${o.tag}.${o.cls} "${o.text}" spans ${o.left}..${o.right} (vw ${scan.vw})`,
    );
  }
  return scan;
}

const TARGETS_SCAN = () => {
  const small = [];
  const unnamed = [];
  for (const el of document.querySelectorAll(
    'button, a, input, select, textarea, [role="button"]',
  )) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const name =
      el.getAttribute("aria-label") ??
      (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 20);
    if (!name) unnamed.push(el.tagName.toLowerCase());
    if (r.width < 43.5 || r.height < 43.5) {
      small.push({
        tag: el.tagName.toLowerCase(),
        name,
        w: Math.round(r.width),
        h: Math.round(r.height),
      });
    }
  }
  return { small, unnamed };
};

async function settle(page, ms = 400) {
  await page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);
}

async function clickButtonByText(page, text) {
  const ok = await page.evaluate((text) => {
    const el = [...document.querySelectorAll("button")].find((b) =>
      (b.textContent ?? "").trim().includes(text),
    );
    if (!el) return false;
    el.click();
    return true;
  }, text);
  if (!ok) throw new Error(`button "${text}" not found`);
}

async function clickTileByWord(page, word) {
  const ok = await page.evaluate((word) => {
    const list = document.querySelector('ul[aria-label="كلمات اللغز"]');
    if (!list) return false;
    const btn = [...list.querySelectorAll("button")].find(
      (b) => (b.textContent ?? "").trim() === word,
    );
    if (!btn) return false;
    btn.click();
    return true;
  }, word);
  if (!ok) throw new Error(`tile "${word}" not found`);
}

/** One click per evaluate so React flushes state between selection toggles. */
async function clickMatrixTiles(page, indices) {
  for (const i of indices) {
    await page.evaluate((i) => {
      const grid = document.querySelector(
        'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
      );
      grid.querySelectorAll("button")[i].click();
    }, i);
    await settle(page, 250);
  }
}

async function loadWordConnections(page) {
  let wcPayload = null;
  const onResponse = async (res) => {
    if (res.url().includes("/api/games/word-connections/next") && res.ok()) {
      try {
        wcPayload = await res.json();
      } catch {}
    }
  };
  page.on("response", onResponse);
  await page.goto(BASE + "/word-connections", {
    waitUntil: "networkidle2",
    timeout: 90000,
  });
  await page.waitForSelector('ul[aria-label="كلمات اللغز"]', { timeout: 30000 });
  // Round 0 hydrates via SSR HydrationBoundary; request a fresh round so the
  // active puzzle payload is observed over HTTP without parsing Flight HTML.
  await clickButtonByText(page, "لغز جديد");
  const deadline = Date.now() + 15000;
  while (!wcPayload?.puzzle?.payload?.groups && Date.now() < deadline) {
    await settle(page, 150);
  }
  await page.waitForSelector('ul[aria-label="كلمات اللغز"]', { timeout: 30000 });
  page.off("response", onResponse);
  if (!wcPayload?.puzzle?.payload?.groups) {
    throw new Error("missing /api/games/word-connections/next payload");
  }
  await settle(page);
  return wcPayload.puzzle.payload;
}

async function main() {
  mkdirSync(SCREENS, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true });

  // ---------- Static overflow sweep ----------
  console.log("\n== Static overflow sweep (routes x widths, doc + element level) ==");
  for (const device of DEVICES) {
    for (const route of ROUTES) {
      const { page, errors, close } = await newPage(browser, device);
      const where = `${route} @${device.id} (${device.width}px)`;
      try {
        await page.goto(BASE + route, { waitUntil: "networkidle2", timeout: 90000 });
        await settle(page, 700);
        const scan = await auditOverflow(page, where);
        if (scan.docOverflow <= 1 && scan.offenders.length === 0) {
          console.log(`  [PASS] ${where}: no overflow`);
        }
        const fatal = errors.filter(
          (e) =>
            !e.includes("net::") &&
            !e.includes("favicon") &&
            !e.includes("Failed to load resource"),
        );
        if (fatal.length) note("FAIL", where, fatal.join(" | "));
      } catch (e) {
        note("FAIL", where, e.message);
      }
      await close();
    }
  }

  // ---------- /daily 6-stage gauntlet @360 ----------
  console.log("\n== /daily 6-stage gauntlet render @360 ==");
  {
    const { page, errors, close } = await newPage(browser, MOBILE_360);
    try {
      await page.goto(BASE + "/daily", { waitUntil: "networkidle2", timeout: 90000 });
      await page.waitForFunction(
        () => document.body.innerText.includes("المرحلة 1 من 6"),
        { timeout: 30000 },
      );
      await settle(page);
      await auditOverflow(page, "/daily stage 1 @360");
      await page.screenshot({ path: join(SCREENS, "daily-stage-1.png") });
      if (errors.length) note("FAIL", "/daily render", errors.join(" | "));
    } catch (e) {
      note("FAIL", "/daily render", e.message);
    }
    await close();
  }

  // ---------- /logic-grid picker dialog @360 ----------
  console.log("\n== /logic-grid picker dialog @360 ==");
  {
    const { page, errors, close } = await newPage(browser, MOBILE_360);
    try {
      await page.goto(BASE + "/logic-grid", {
        waitUntil: "networkidle2",
        timeout: 90000,
      });
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("button")].some((b) =>
            b.textContent.includes("اختر لغزًا"),
          ),
        { timeout: 30000 },
      );
      await settle(page);
      await clickButtonByText(page, "اختر لغزًا");
      await page.waitForSelector('[role="dialog"]', { timeout: 10000 });
      await settle(page, 300);
      await auditOverflow(page, "/logic-grid picker dialog @360");
      const dialogRect = await page.evaluate(() => {
        const d = document.querySelector('[role="dialog"]');
        const r = d.getBoundingClientRect();
        return {
          left: Math.round(r.left),
          right: Math.round(r.right),
          vw: document.documentElement.clientWidth,
        };
      });
      if (dialogRect.left < -1 || dialogRect.right > dialogRect.vw + 1) {
        note(
          "FAIL",
          "/logic-grid dialog",
          `dialog spans ${dialogRect.left}..${dialogRect.right} (vw ${dialogRect.vw})`,
        );
      } else {
        console.log(
          `  [PASS] /logic-grid dialog within viewport (${dialogRect.left}..${dialogRect.right}/${dialogRect.vw})`,
        );
      }
      await page.screenshot({ path: join(SCREENS, "logic-picker-dialog.png") });
      await page.keyboard.press("Escape");
      await settle(page, 250);
      if (errors.length) note("FAIL", "/logic-grid dialog", errors.join(" | "));
    } catch (e) {
      note("FAIL", "/logic-grid dialog", e.message);
    }
    await close();
  }

  // ---------- /word-connections playable flow ----------
  console.log("\n== /word-connections playable flow @360 ==");
  {
    const { page, errors, close } = await newPage(browser, MOBILE_360);
    try {
      const payload = await loadWordConnections(page);
      const group1Obj = payload.groups.find((g) => g.difficulty === 1);
      const group1 = group1Obj.words;
      const group2Word = payload.groups.find((g) => g.difficulty === 2).words[0];

      // wrong submit: 3 of group 1 + 1 of group 2 -> mistake + one-away banner
      for (const w of group1.slice(0, 3)) await clickTileByWord(page, w);
      await clickTileByWord(page, group2Word);
      await settle(page, 200);
      await clickButtonByText(page, "إرسال");
      await settle(page, 500);

      const mistakes = await page.evaluate(() => {
        const el = document.querySelector('[aria-label^="الأخطاء"]');
        return el ? el.getAttribute("aria-label") : null;
      });
      console.log(`  after wrong submit: ${mistakes}`);
      if (mistakes !== "الأخطاء 1 من 4")
        note("FAIL", "/word-connections wrong submit", `counter = ${mistakes}`);
      const oneAway = await page.evaluate(() =>
        [...document.querySelectorAll('p[role="status"]')].some((p) =>
          p.textContent.includes("قريب جدًا"),
        ),
      );
      console.log(`  one-away banner after wrong submit: ${oneAway}`);
      if (!oneAway)
        note(
          "FAIL",
          "/word-connections one-away",
          "banner not shown after wrong submit with 3 of one group",
        );
      await auditOverflow(page, "/word-connections mistake @360");
      await page.screenshot({ path: join(SCREENS, "daily-mistake.png") });

      // banner clears on the next selection change
      await clickTileByWord(page, group1[0]);
      await settle(page, 300);
      const cleared = await page.evaluate(
        () =>
          ![...document.querySelectorAll('p[role="status"]')].some((p) =>
            p.textContent.includes("قريب جدًا"),
          ),
      );
      console.log(`  one-away banner cleared on next selection: ${cleared}`);

      // correct group 1 submission
      for (const w of group1.slice(1)) await clickTileByWord(page, w);
      await settle(page, 150);
      await clickButtonByText(page, "إرسال");
      await settle(page, 700);
      const band = await page.evaluate(
        (word, label) => {
          return [...document.querySelectorAll("div,section")].some(
            (d) => d.textContent.includes(word) && d.textContent.includes(label),
          );
        },
        group1[0],
        group1Obj.label,
      );
      console.log(`  group-1 band revealed: ${band}`);
      if (!band)
        note(
          "FAIL",
          "/word-connections reveal",
          "group band not shown after correct submit",
        );
      await auditOverflow(page, "/word-connections reveal @360");
      await page.screenshot({ path: join(SCREENS, "daily-reveal.png") });

      // shuffle
      await clickButtonByText(page, "خلط");
      await settle(page, 600);
      await auditOverflow(page, "/word-connections shuffle @360");
      if (errors.length) note("FAIL", "/word-connections flow", errors.join(" | "));
    } catch (e) {
      note("FAIL", "/word-connections flow", e.message);
      if (errors.length)
        note("FAIL", "/word-connections flow errors", errors.join(" | "));
    }
    await close();
  }

  // ---------- /word-connections won result + share toasts ----------
  console.log("\n== /word-connections won result + share toasts @360 ==");
  for (const [label, reject] of [
    ["success", false],
    ["error", true],
  ]) {
    const { page, errors, close } = await newPage(browser, MOBILE_360);
    try {
      // headless navigator.share never resolves: force the clipboard path
      await page.evaluateOnNewDocument((reject) => {
        Object.defineProperty(navigator, "share", {
          configurable: true,
          value: undefined,
        });
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: reject
              ? () => Promise.reject(new DOMException("denied", "NotAllowedError"))
              : (text) => Promise.resolve(text),
          },
        });
      }, reject);
      const payload = await loadWordConnections(page);
      for (const group of payload.groups) {
        for (const w of group.words) await clickTileByWord(page, w);
        await settle(page, 250);
        await clickButtonByText(page, "إرسال");
        // Respect the server's 3.5s minimum solve duration for /api/games/guest/prepare-claim.
        await settle(page, 750);
      }
      await page.waitForFunction(
        () => document.body.innerText.includes("أحسنت! حللت اللغز"),
        { timeout: 15000 },
      );
      await settle(page, 400);
      await auditOverflow(page, `/word-connections won pre-share @360 (${label})`);
      await page.screenshot({ path: join(SCREENS, `daily-won-${label}.png`) });

      await clickButtonByText(page, "شارك النتيجة");
      await page.waitForSelector("[data-sonner-toast]", { timeout: 15000 });
      await settle(page, 300);
      const toast = await page.evaluate(() => {
        const t = document.querySelector("[data-sonner-toast]");
        const r = t.getBoundingClientRect();
        return {
          text: t.textContent.trim(),
          left: Math.round(r.left),
          right: Math.round(r.right),
          vw: document.documentElement.clientWidth,
        };
      });
      console.log(
        `  toast (${label}): "${toast.text}" spans ${toast.left}..${toast.right} of ${toast.vw}`,
      );
      const expected = label === "success" ? "نُسِخت نتيجتك" : "تعذّر نسخ النتيجة";
      if (!toast.text.includes(expected))
        note("FAIL", `/word-connections toast ${label}`, `got "${toast.text}"`);
      if (toast.left < -1 || toast.right > toast.vw + 1)
        note("FAIL", `/word-connections toast ${label}`, "toast overflows viewport");
      await page.screenshot({ path: join(SCREENS, `daily-toast-${label}.png`) });
      // toast at 320 too (narrowest)
      await page.setViewport({
        width: 320,
        height: 640,
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      });
      await settle(page, 400);
      await auditOverflow(page, `/word-connections toast ${label} @320`);
      if (errors.length)
        note("FAIL", `/word-connections won ${label}`, errors.join(" | "));
    } catch (e) {
      note("FAIL", `/word-connections won ${label}`, e.message);
      if (errors.length)
        note("FAIL", `/word-connections won ${label} errors`, errors.join(" | "));
    }
    await close();
  }

  // ---------- /matrix flow to game over ----------
  console.log("\n== /matrix flow to game over @360 ==");
  {
    const { page, errors, close } = await newPage(browser, MOBILE_360);
    try {
      await page.goto(BASE + "/matrix", { waitUntil: "networkidle2", timeout: 90000 });
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("button")].some((b) =>
            b.textContent.includes("ابدأ اللعب"),
          ),
        { timeout: 30000 },
      );
      await settle(page);
      await clickButtonByText(page, "ابدأ اللعب");

      for (let round = 0; round < 3; round++) {
        await page.waitForSelector('div[role="img"][aria-label^="لوحة المستوى"]', {
          timeout: 15000,
        });
        const lit = await page.evaluate(() => {
          const grid = document.querySelector(
            'div[role="img"][aria-label^="لوحة المستوى"]',
          );
          return [...grid.children]
            .map((c, i) => (c.className.includes("bg-primary") ? i : -1))
            .filter((i) => i >= 0);
        });
        await page.waitForFunction(
          () =>
            !!document.querySelector(
              'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
            ),
          { timeout: 15000 },
        );
        await auditOverflow(page, `/matrix input round ${round} @360`);
        // click lit.length wrong tiles, one at a time (auto-submit at count)
        const wrong = await page.evaluate((lit) => {
          const grid = document.querySelector(
            'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
          );
          return [...grid.querySelectorAll("button")]
            .map((_, i) => i)
            .filter((i) => !lit.includes(i))
            .slice(0, lit.length);
        }, lit);
        await clickMatrixTiles(page, wrong);
        console.log(
          `  round ${round}: lit=${JSON.stringify(lit)} wrong-clicked=${wrong.length}`,
        );
        await settle(page, 600); // next reveal
      }
      await page.waitForFunction(
        () => document.body.innerText.includes("انتهى التدريب"),
        { timeout: 15000 },
      );
      await settle(page, 400);
      const over = await page.evaluate(() =>
        document.body.innerText.slice(0, 160).replace(/\s+/g, " "),
      );
      console.log(`  game-over screen: "${over}"`);
      await auditOverflow(page, "/matrix game over @360");
      await page.screenshot({ path: join(SCREENS, "matrix-game-over.png") });
      if (errors.length) note("FAIL", "/matrix flow", errors.join(" | "));
    } catch (e) {
      note("FAIL", "/matrix flow", e.message);
      if (errors.length) note("FAIL", "/matrix flow errors", errors.join(" | "));
    }
    await close();
  }

  // ---------- /matrix correct run to 6x6 ----------
  console.log("\n== /matrix correct run to 6x6, worst-case grid audit @320/@360 ==");
  {
    const { page, errors, close } = await newPage(browser, MOBILE_360);
    try {
      await page.goto(BASE + "/matrix", { waitUntil: "networkidle2", timeout: 90000 });
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("button")].some((b) =>
            b.textContent.includes("ابدأ اللعب"),
          ),
        { timeout: 30000 },
      );
      await clickButtonByText(page, "ابدأ اللعب");

      let level = 0;
      let size = 9;
      for (let round = 0; round < 14; round++) {
        await page.waitForSelector('div[role="img"][aria-label^="لوحة المستوى"]', {
          timeout: 15000,
        });
        const info = await page.evaluate(() => {
          const grid = document.querySelector(
            'div[role="img"][aria-label^="لوحة المستوى"]',
          );
          const label = grid.getAttribute("aria-label");
          return {
            lit: [...grid.children]
              .map((c, i) => (c.className.includes("bg-primary") ? i : -1))
              .filter((i) => i >= 0),
            size: Number(label.match(/من (\d+)$/)[1]),
          };
        });
        level++;
        size = info.size;
        if (size === 36) break;
        await page.waitForFunction(
          () =>
            !!document.querySelector(
              'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
            ),
          { timeout: 15000 },
        );
        await clickMatrixTiles(page, info.lit);
        await settle(page, 500);
      }
      console.log(
        `  reached level ${level} (grid ${Math.sqrt(size)}x${Math.sqrt(size)})`,
      );
      if (size !== 36) note("FAIL", "/matrix 6x6", `stopped at grid size ${size}`);
      for (const w of [DEVICES[3], MOBILE_360]) {
        await page.setViewport({
          width: w.width,
          height: w.height,
          deviceScaleFactor: 2,
          isMobile: true,
          hasTouch: true,
        });
        await settle(page, 500);
        await auditOverflow(page, `/matrix 6x6 @${w.id}`);
        const tile = await page.evaluate(() => {
          // the reveal (role=img) and input (role=group) grids share geometry
          const grid =
            document.querySelector('div[role="img"][aria-label^="لوحة المستوى"]') ??
            document.querySelector(
              'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
            );
          if (!grid) return null;
          const r = grid.children[0].getBoundingClientRect();
          return { w: Math.round(r.width), h: Math.round(r.height) };
        });
        if (tile) {
          console.log(`  6x6 tile: ${tile.w}x${tile.h}px @${w.id}`);
          if (tile.w < 44 || tile.h < 44)
            note("FAIL", `/matrix 6x6 tile @${w.id}`, `${tile.w}x${tile.h}px < 44px`);
        } else {
          note("FAIL", `/matrix 6x6 tile @${w.id}`, "no grid found to measure");
        }
        await page.screenshot({ path: join(SCREENS, `matrix-6x6-${w.id}.png`) });
      }
      if (errors.length) note("FAIL", "/matrix 6x6", errors.join(" | "));
    } catch (e) {
      note("FAIL", "/matrix 6x6", e.message);
      if (errors.length) note("FAIL", "/matrix 6x6 errors", errors.join(" | "));
    }
    await close();
  }

  // ---------- Keyboard-only play ----------
  console.log("\n== Keyboard-only play @360 ==");
  {
    const { page, errors, close } = await newPage(browser, MOBILE_360);
    try {
      // /word-connections: keyboard-select a tile, verify toggle + focus ring, submit via Enter
      const payload = await loadWordConnections(page);
      const group1 = payload.groups.find((g) => g.difficulty === 1).words;

      const order = await page.evaluate(() =>
        [...document.querySelectorAll('ul[aria-label="كلمات اللغز"] button')].map((b) =>
          b.textContent.trim(),
        ),
      );
      const firstIdx = order.indexOf(group1[0]);
      await page.evaluate((i) => {
        [...document.querySelectorAll('ul[aria-label="كلمات اللغز"] button')][
          i
        ].focus();
      }, firstIdx);
      await page.keyboard.press("Space");
      await settle(page, 200);
      const pressed = await page.evaluate((w) => {
        const btn = [
          ...document.querySelectorAll('ul[aria-label="كلمات اللغز"] button'),
        ].find((b) => b.textContent.trim() === w);
        return btn?.getAttribute("aria-pressed");
      }, group1[0]);
      console.log(`  Space toggles tile aria-pressed: ${pressed}`);
      if (pressed !== "true")
        note("FAIL", "/daily keyboard", "Space did not toggle selection");

      const focusState = await page.evaluate(() => {
        const el = document.activeElement;
        const style = getComputedStyle(el);
        return {
          focusVisible: el.matches(":focus-visible"),
          ring: style.boxShadow !== "none" || style.outlineStyle !== "none",
        };
      });
      console.log(
        `  :focus-visible=${focusState.focusVisible}, visible ring=${focusState.ring}`,
      );
      if (!focusState.focusVisible)
        note(
          "FAIL",
          "/daily keyboard",
          ":focus-visible not matching after keyboard press",
        );
      if (!focusState.ring)
        note(
          "FAIL",
          "/daily keyboard",
          "no visible focus indicator on the selected tile",
        );

      // select the rest of the group, then activate the focused submit via Enter
      for (const w of group1.slice(1)) await clickTileByWord(page, w);
      await settle(page, 150);
      await page.evaluate(() =>
        [...document.querySelectorAll("button")]
          .find((b) => b.textContent.trim() === "إرسال")
          .focus(),
      );
      await page.keyboard.press("Enter");
      await settle(page, 700);
      const bandShown = await page.evaluate(
        (w) => document.body.innerText.includes(w),
        group1[0],
      );
      console.log(`  Enter submitted correct group, band shown: ${bandShown}`);
      if (!bandShown) note("FAIL", "/daily keyboard", "Enter did not submit");
      await auditOverflow(page, "/daily keyboard result @360");
      await page.screenshot({ path: join(SCREENS, "daily-keyboard.png") });

      // /matrix: Space toggles the autofocused first tile in input phase
      await page.goto(BASE + "/matrix", { waitUntil: "networkidle2", timeout: 90000 });
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("button")].some((b) =>
            b.textContent.includes("ابدأ اللعب"),
          ),
        { timeout: 30000 },
      );
      await clickButtonByText(page, "ابدأ اللعب");
      await page.waitForFunction(
        () =>
          !!document.querySelector(
            'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
          ),
        { timeout: 15000 },
      );
      await page.keyboard.press("Space"); // tile 0 has autofocus
      await settle(page, 200);
      const matrixPressed = await page.evaluate(() => {
        const grid = document.querySelector(
          'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
        );
        return grid.querySelectorAll('button[aria-pressed="true"]').length;
      });
      console.log(`  /matrix Space toggled tiles: ${matrixPressed}`);
      if (matrixPressed !== 1)
        note("FAIL", "/matrix keyboard", "Space did not toggle tile 0");
      if (errors.length) note("FAIL", "keyboard pass", errors.join(" | "));
    } catch (e) {
      note("FAIL", "keyboard pass", e.message);
      if (errors.length) note("FAIL", "keyboard pass errors", errors.join(" | "));
    }
    await close();
  }

  // The Tab walk needs a page whose input modality was never touched by
  // programmatic el.click() calls: Chromium keys :focus-visible off the last
  // interaction modality, and scripted clicks read as pointer even after a
  // navigation (verified: a fresh tab walks /about with focus-visible true).
  console.log("\n== Keyboard Tab walk (/about, fresh page) @360 ==");
  {
    const { page, errors, close } = await newPage(browser, MOBILE_360);
    try {
      await page.goto(BASE + "/about", { waitUntil: "networkidle2", timeout: 90000 });
      await settle(page, 1200);
      let stops = 0;
      let allVisible = true;
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press("Tab");
        await settle(page, 120);
        const state = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          // next dev only: the dev-tools portal steals a Tab stop in
          // development; it does not exist in a production build.
          if (el.tagName === "NEXTJS-PORTAL" || el.closest("nextjs-portal")) {
            return { skip: true };
          }
          return {
            name: (el.getAttribute("aria-label") ?? el.textContent ?? "")
              .trim()
              .slice(0, 18),
            visible: el.matches(":focus-visible"),
          };
        });
        if (state === null) break; // wrapped past the last focusable
        if (state.skip) continue;
        stops++;
        if (!state.visible) allVisible = false;
      }
      console.log(
        `  /about Tab walk: ${stops} stops, all :focus-visible=${allVisible}`,
      );
      if (stops === 0)
        note("FAIL", "/about keyboard", "no focusable stops in Tab walk");
      if (!allVisible)
        note("FAIL", "/about keyboard", "some keyboard stop lacks :focus-visible");
      if (errors.length) note("FAIL", "keyboard pass", errors.join(" | "));
    } catch (e) {
      note("FAIL", "keyboard pass", e.message);
      if (errors.length) note("FAIL", "keyboard pass errors", errors.join(" | "));
    }
    await close();
  }

  // ---------- Touch targets + accessible names ----------
  console.log("\n== Touch-target + accessible-name audit @360 (all routes) ==");
  for (const route of ROUTES) {
    const { page, close } = await newPage(browser, MOBILE_360);
    try {
      await page.goto(BASE + route, { waitUntil: "networkidle2", timeout: 90000 });
      await settle(page, 700);
      const { small, unnamed } = await page.evaluate(TARGETS_SCAN);
      for (const s of small)
        note("INFO", `/targets ${route} @360`, `${s.tag} "${s.name}" ${s.w}x${s.h}px`);
      for (const u of unnamed) note("FAIL", `/labels ${route} @360`, `unnamed ${u}`);
      if (!small.length && !unnamed.length)
        console.log(`  [PASS] ${route}: all targets >= 44px, all named`);
    } catch (e) {
      note("FAIL", `/targets ${route}`, e.message);
    }
    await close();
  }

  // ---------- Reduced motion ----------
  console.log("\n== prefers-reduced-motion pass @360 ==");
  {
    const { page, errors, close } = await newPage(browser, MOBILE_360);
    try {
      await page.emulateMediaFeatures([
        { name: "prefers-reduced-motion", value: "reduce" },
      ]);
      await page.goto(BASE + "/daily", { waitUntil: "networkidle2", timeout: 90000 });
      await page.waitForFunction(
        () => document.body.innerText.includes("المرحلة 1 من 6"),
        { timeout: 30000 },
      );
      await settle(page, 300);
      await auditOverflow(page, "reduced-motion /daily @360");

      // playable /word-connections board + win under reduced motion: zero confetti canvases
      const payload = await loadWordConnections(page);
      await auditOverflow(page, "reduced-motion /word-connections playable @360");
      for (const group of payload.groups) {
        for (const w of group.words) await clickTileByWord(page, w);
        await settle(page, 250);
        await clickButtonByText(page, "إرسال");
        await settle(page, 750);
      }
      await page.waitForFunction(
        () => document.body.innerText.includes("أحسنت! حللت اللغز"),
        { timeout: 15000 },
      );
      await settle(page, 500);
      const confetti = await page.evaluate(
        () => document.querySelectorAll("canvas").length,
      );
      console.log(`  canvases on won result under reduced motion: ${confetti}`);
      if (confetti > 0)
        note(
          "FAIL",
          "reduced motion",
          "confetti canvas present under prefers-reduced-motion",
        );
      await page.screenshot({ path: join(SCREENS, "daily-won-reduced-motion.png") });
      if (errors.length) note("FAIL", "reduced motion", errors.join(" | "));
    } catch (e) {
      note("FAIL", "reduced motion", e.message);
      if (errors.length) note("FAIL", "reduced motion errors", errors.join(" | "));
    }
    await close();
  }

  await browser.close();

  const fails = findings.filter((f) => f.kind === "FAIL");
  const warns = findings.filter((f) => f.kind === "WARN");
  console.log(
    `\n== Summary: ${fails.length} FAIL / ${warns.length} WARN / ${findings.length - fails.length - warns.length} INFO ==`,
  );
  for (const f of fails) console.log(`  FAIL ${f.where}: ${f.detail}`);
  for (const f of warns) console.log(`  WARN ${f.where}: ${f.detail}`);
  process.exit(fails.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
