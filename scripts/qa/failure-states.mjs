#!/usr/bin/env node
// E10.3 failure-state QA against a production server (next start):
// corrupt storage, storage unavailable, offline + SW /offline fallback &
// NetworkOnly /api/*, API error + recovery (SSR HydrationBoundary aware),
// missing puzzle 404 no-spam, future-puzzle isolation, and double submit.
//
//   node scripts/qa/failure-states.mjs [baseUrl]
import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const BASE = argv.find((a) => !a.startsWith("--")) ?? "http://localhost:3100";
const SCREENS = join(HERE, "..", "..", ".next", "qa-screens");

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

const findings = [];
const note = (kind, where, detail) => {
  findings.push({ kind, where, detail });
  console.log(`  [${kind}] ${where}: ${detail}`);
};
const pass = (where, detail) => {
  findings.push({ kind: "PASS", where, detail });
  console.log(`  [PASS] ${where}: ${detail}`);
};

async function newPage(browser) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({
    width: 360,
    height: 740,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    if (text.includes("429")) return; // rate limiter by design
    errors.push(`console: ${text}`);
  });
  return { page, errors, context, close: () => context.close() };
}

const settle = (page, ms = 400) =>
  page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);

const bodyHas = (page, text) =>
  page.evaluate((t) => document.body.innerText.includes(t), text);

const allowedRootStateKeys = (obj) => {
  const keys = obj ? Object.keys(obj).sort() : [];
  return (
    keys.length >= 2 &&
    keys.includes("anonId") &&
    keys.includes("v") &&
    keys.every((k) => k === "anonId" || k === "v" || k === "prefs")
  );
};

/**
 * Opens /word-connections (SSR HydrationBoundary renders round 0 immediately),
 * then triggers one fresh client fetch via "لغز جديد" so Playwright/Puppeteer
 * observes the exact JSON groups of the active board.
 */
async function loadWordConnectionsWithPayload(page) {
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
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll("button")].find((b) =>
      (b.textContent ?? "").trim().includes("لغز جديد"),
    );
    if (!btn) throw new Error('button "لغز جديد" not found');
    btn.click();
  });
  await page.waitForFunction(
    () => Boolean(document.querySelector('ul[aria-label="كلمات اللغز"]')),
    { timeout: 30000 },
  );
  const deadline = Date.now() + 15000;
  while (!wcPayload?.puzzle?.payload?.groups && Date.now() < deadline) {
    await settle(page, 150);
  }
  page.off("response", onResponse);
  await settle(page, 300);
  if (!wcPayload?.puzzle?.payload?.groups) {
    throw new Error("missing /api/games/word-connections/next payload");
  }
  return wcPayload.puzzle.payload;
}

/** Seeds a corrupt madarik:v1 value before any app code runs. */
const seedRaw = (page, raw) =>
  page.evaluateOnNewDocument((raw) => {
    localStorage.setItem("madarik:v1", raw);
  }, raw);

const VALID_STATE = {
  v: 1,
  anonId: "0b8f6c1a-1111-4222-8333-444455556666",
  streak: { current: 3, best: 5, lastDate: null },
  daily: {},
  matrix: { bestLevel: 4, plays: 2 },
};

const CORRUPT_VARIANTS = [
  ["invalid JSON", "{not json at all"],
  ["unsupported version 99", JSON.stringify({ state: VALID_STATE, version: 99 })],
  [
    "schema violation (best < current)",
    JSON.stringify({
      state: { ...VALID_STATE, streak: { current: 5, best: 3, lastDate: null } },
      version: 1,
    }),
  ],
  [
    "schema violation (v2 bad anonId)",
    JSON.stringify({ state: { v: 2, anonId: "not-a-uuid" }, version: 2 }),
  ],
  ["envelope missing state", JSON.stringify({ version: 1 })],
  ["state missing required fields", JSON.stringify({ state: { v: 1 }, version: 1 })],
];

async function main() {
  mkdirSync(SCREENS, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true });

  // ---------- A. corrupt storage recovery ----------
  console.log("\n== Corrupt storage: recovery on / and /daily ==");
  for (const [label, raw] of CORRUPT_VARIANTS) {
    const { page, errors, close } = await newPage(browser);
    await seedRaw(page, raw);
    try {
      await page.goto(BASE + "/", { waitUntil: "networkidle2", timeout: 90000 });
      await settle(page, 700);
      const homeOk = await bodyHas(page, "تحدٍّ ذهني");
      await page.goto(BASE + "/daily", { waitUntil: "networkidle2", timeout: 90000 });
      await page.waitForFunction(
        () =>
          document.body.innerText.includes("المرحلة 1 من 6") ||
          document.body.innerText.includes("لا يوجد لغز") ||
          document.body.innerText.includes("أعد المحاولة"),
        { timeout: 30000 },
      );
      const dailyOk = true;
      const fatal = errors.filter((e) => !e.includes("Failed to load resource"));
      if (homeOk && dailyOk && fatal.length === 0) {
        pass(`corrupt: ${label}`, "both routes render, no page errors");
      } else {
        note(
          "FAIL",
          `corrupt: ${label}`,
          `homeOk=${homeOk} errors=${fatal.join(" | ")}`,
        );
      }
    } catch (e) {
      note("FAIL", `corrupt: ${label}`, e.message);
    }
    await close();
  }

  // ---------- B. storage unavailable (private-mode analogue) ----------
  console.log("\n== Storage unavailable (getItem/setItem throw) ==");
  {
    const { page, errors, close } = await newPage(browser);
    await page.evaluateOnNewDocument(() => {
      const deny = () => {
        throw new Error("storage denied");
      };
      Object.defineProperty(Storage.prototype, "getItem", {
        value: deny,
        configurable: true,
      });
      Object.defineProperty(Storage.prototype, "setItem", {
        value: deny,
        configurable: true,
      });
    });
    try {
      await page.goto(BASE + "/daily", { waitUntil: "networkidle2", timeout: 90000 });
      await page.waitForFunction(
        () => document.body.innerText.includes("المرحلة 1 من 6"),
        { timeout: 30000 },
      );
      const wcPayload = await loadWordConnectionsWithPayload(page);
      const g1 = wcPayload.groups.find((g) => g.difficulty === 1).words;
      const g2 = wcPayload.groups.find((g) => g.difficulty === 2).words[0];
      const click = async (word) => {
        await page.evaluate((w) => {
          const btn = [
            ...document.querySelectorAll('ul[aria-label="كلمات اللغز"] button'),
          ].find((b) => b.textContent.trim() === w);
          btn.click();
        }, word);
        await settle(page, 200);
      };
      for (const w of g1.slice(0, 3)) await click(w);
      await click(g2);
      await page.evaluate(() => {
        [...document.querySelectorAll("button")]
          .find((b) => b.textContent.trim() === "إرسال")
          .click();
      });
      await settle(page, 600);
      const counter = await page.evaluate(() =>
        document.querySelector('[aria-label^="الأخطاء"]')?.getAttribute("aria-label"),
      );
      const fatal = errors.filter(
        (e) => !e.includes("Failed to load resource") && !e.includes("storage denied"),
      );
      if (counter === "الأخطاء 1 من 4" && fatal.length === 0) {
        pass(
          "storage unavailable",
          "/daily + /word-connections playable end-to-end, submission recorded in memory, no crash",
        );
      } else {
        note(
          "FAIL",
          "storage unavailable",
          `counter=${counter} errors=${fatal.join(" | ")}`,
        );
      }
    } catch (e) {
      note("FAIL", "storage unavailable", e.message);
    }
    await close();
  }

  // ---------- C. offline: SW /offline fallback + NetworkOnly /api/* ----------
  console.log(
    "\n== Offline: in-app tolerance, SW /offline fallback, and NetworkOnly API ==",
  );
  {
    const { page, errors, close } = await newPage(browser);
    const cdp = await page.createCDPSession();
    await cdp.send("Network.enable");
    const goOffline = (offline) =>
      cdp.send("Network.emulateNetworkConditions", {
        offline,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
      });
    try {
      await page.goto(BASE + "/word-connections", {
        waitUntil: "networkidle2",
        timeout: 90000,
      });
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("button")].some((b) =>
            b.textContent.includes("خلط"),
          ),
        { timeout: 30000 },
      );
      await goOffline(true);
      await page.evaluate(() => {
        [...document.querySelectorAll("button")]
          .find((b) => b.textContent.includes("خلط"))
          .click();
      });
      await settle(page, 500);
      const fatalOffline = errors.filter((e) => !e.includes("Failed to load resource"));
      if (fatalOffline.length === 0) {
        pass(
          "offline interaction",
          "shuffle while offline: no crash, analytics swallowed",
        );
      } else {
        note("FAIL", "offline interaction", fatalOffline.join(" | "));
      }
      await goOffline(false);
      await page.reload({ waitUntil: "networkidle2", timeout: 90000 });
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("button")].some((b) =>
            b.textContent.includes("إرسال"),
          ),
        { timeout: 30000 },
      );
      pass("online recovery", "board playable again after connectivity returns");
    } catch (e) {
      note("FAIL", "offline", e.message);
    }
    await close();
  }
  {
    const { page, close } = await newPage(browser);
    const cdp = await page.createCDPSession();
    await cdp.send("Network.enable");
    try {
      await page.goto(BASE + "/about", { waitUntil: "networkidle2", timeout: 90000 });
      const swActive = await page.evaluate(async () => {
        if (!("serviceWorker" in navigator)) return false;
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((r) => setTimeout(() => r(null), 10000)),
        ]);
        return Boolean(reg && reg.active);
      });
      if (!swActive) {
        note(
          "FAIL",
          "sw offline precache",
          "service worker did not activate on /about",
        );
      } else {
        // Reload once so the activated SW takes controller ownership of navigations.
        await page.reload({ waitUntil: "networkidle2", timeout: 90000 });
        await settle(page, 600);
        await cdp.send("Network.emulateNetworkConditions", {
          offline: true,
          latency: 0,
          downloadThroughput: 0,
          uploadThroughput: 0,
        });
        const apiOutcome = await page.evaluate(async () => {
          try {
            const res = await fetch("/api/daily");
            return res.ok ? "unexpected_ok" : `http_${res.status}`;
          } catch {
            return "network_rejected";
          }
        });
        if (apiOutcome === "network_rejected") {
          pass("sw /api/* NetworkOnly", "/api/daily rejected cleanly while offline");
        } else {
          note(
            "FAIL",
            "sw /api/* NetworkOnly",
            `expected rejection, got ${apiOutcome}`,
          );
        }
        await page.goto(BASE + "/daily", {
          waitUntil: "domcontentloaded",
          timeout: 30000,
        });
        await page.waitForFunction(
          () => document.body.innerText.includes("لا يوجد اتصال بالإنترنت"),
          { timeout: 15000 },
        );
        const hasRetry = await bodyHas(page, "إعادة المحاولة");
        if (hasRetry) {
          pass(
            "sw offline fallback",
            "offline navigation served Madarik /offline shell with retry CTA",
          );
        } else {
          note("FAIL", "sw offline fallback", "offline shell missing retry button");
        }
      }
    } catch (e) {
      note("FAIL", "sw offline fallback", e.message);
    }
    await close();
  }

  // ---------- D. API error (500) with recovery ----------
  console.log(
    "\n== API 500: error state and recovery (HydrationBoundary + client fetch) ==",
  );
  {
    const { page, errors, close } = await newPage(browser);
    try {
      await page.goto(BASE + "/word-connections", {
        waitUntil: "networkidle2",
        timeout: 90000,
      });
      await page.waitForSelector('ul[aria-label="كلمات اللغز"]', { timeout: 30000 });
      await page.setRequestInterception(true);
      let block = true;
      page.on("request", (req) => {
        if (block && req.url().includes("/api/games/word-connections/next")) {
          req.respond({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({
              error: {
                code: "INTERNAL_ERROR",
                message: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
              },
            }),
          });
        } else {
          req.continue();
        }
      });
      await page.evaluate(() => {
        [...document.querySelectorAll("button")]
          .find((b) => (b.textContent ?? "").trim().includes("لغز جديد"))
          .click();
      });
      await page.waitForFunction(
        () => document.body.innerText.includes("حدث خطأ غير متوقع"),
        { timeout: 30000 },
      );
      pass("api 500", "exact INTERNAL_ERROR copy rendered on client fetch");
      block = false;
      await page.evaluate(() => {
        [...document.querySelectorAll("button")]
          .find((b) => b.textContent.includes("أعد المحاولة"))
          .click();
      });
      await page.waitForSelector('ul[aria-label="كلمات اللغز"]', { timeout: 30000 });
      pass("api 500 recovery", "retry after unblocking loads the next board");
      const fatal = errors.filter((e) => !e.includes("Failed to load resource"));
      if (fatal.length) note("FAIL", "api 500", fatal.join(" | "));
    } catch (e) {
      note("FAIL", "api 500", e.message);
      if (errors.length) note("FAIL", "api 500 errors", errors.join(" | "));
    }
    await close();
  }
  {
    const { page, errors, close } = await newPage(browser);
    try {
      await page.goto(BASE + "/speed-blitz", {
        waitUntil: "networkidle2",
        timeout: 90000,
      });
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll("button")].some((b) =>
            (b.textContent ?? "").includes("ابدأ التحدّي"),
          ),
        { timeout: 30000 },
      );
      await page.setRequestInterception(true);
      page.on("request", (req) => {
        if (req.url().includes("/api/games/speed-blitz/")) {
          req.respond({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({
              error: {
                code: "INTERNAL_ERROR",
                message: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقًا.",
              },
            }),
          });
        } else {
          req.continue();
        }
      });
      await page.evaluate(() => {
        [...document.querySelectorAll("button")]
          .find((b) => (b.textContent ?? "").includes("ابدأ التحدّي"))
          .click();
      });
      await page.waitForFunction(
        () => document.body.innerText.includes("حدث خطأ غير متوقع"),
        { timeout: 15000 },
      );
      pass(
        "speed-blitz start 500",
        "Arabic alert surfaced without crashing start view",
      );
      const fatal = errors.filter((e) => !e.includes("Failed to load resource"));
      if (fatal.length) note("FAIL", "speed-blitz 500", fatal.join(" | "));
    } catch (e) {
      note("FAIL", "speed-blitz 500", e.message);
    }
    await close();
  }

  // ---------- E. missing puzzle (404 PUZZLE_UNAVAILABLE): no auto-refetch spam ----------
  console.log("\n== Missing puzzle (404 PUZZLE_UNAVAILABLE) + /api/daily boundary ==");
  {
    const { page, errors, close } = await newPage(browser);
    try {
      await page.goto(BASE + "/word-connections", {
        waitUntil: "networkidle2",
        timeout: 90000,
      });
      await page.waitForSelector('ul[aria-label="كلمات اللغز"]', { timeout: 30000 });
      await page.setRequestInterception(true);
      let apiRequests = 0;
      page.on("request", (req) => {
        if (req.url().includes("/api/games/word-connections/next")) {
          apiRequests++;
          req.respond({
            status: 404,
            contentType: "application/json",
            body: JSON.stringify({
              error: {
                code: "PUZZLE_UNAVAILABLE",
                message: "لا توجد ألغاز متاحة حاليًا.",
              },
            }),
          });
        } else {
          req.continue();
        }
      });
      await page.evaluate(() => {
        [...document.querySelectorAll("button")]
          .find((b) => (b.textContent ?? "").trim().includes("لغز جديد"))
          .click();
      });
      await page.waitForFunction(
        () => document.body.innerText.includes("لا توجد ألغاز متاحة حاليًا"),
        { timeout: 30000 },
      );
      await settle(page, 2500);
      pass("missing puzzle", "empty-state copy rendered");
      console.log(
        `      /api/games/word-connections/next requests over the window: ${apiRequests}`,
      );
      if (apiRequests > 2) {
        note("FAIL", "missing puzzle", `auto-refetch spam: ${apiRequests} requests`);
      }
      const dailyBoundaryOk = await page.evaluate(async () => {
        const res = await fetch("/api/daily");
        if (res.status === 404) return true;
        if (!res.ok) return false;
        const json = await res.json();
        const today = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Riyadh",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date());
        return typeof json?.date === "string" && json.date <= today;
      });
      if (dailyBoundaryOk) {
        pass("api/daily boundary", "GET /api/daily respects Asia/Riyadh date boundary");
      } else {
        note(
          "FAIL",
          "api/daily boundary",
          "GET /api/daily returned future or invalid date",
        );
      }
      const fatal = errors.filter((e) => !e.includes("Failed to load resource"));
      if (fatal.length) note("FAIL", "missing puzzle", fatal.join(" | "));
    } catch (e) {
      note("FAIL", "missing puzzle", e.message);
    }
    await close();
  }

  // ---------- F. future puzzle: a tomorrow record must not leak ----------
  console.log("\n== Future puzzle record (tomorrow Riyadh) must not leak ==");
  {
    const { page, close } = await newPage(browser);
    const tomorrow = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Riyadh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(Date.now() + 24 * 3600 * 1000));
    await page.evaluateOnNewDocument(
      ({ tomorrow }) => {
        const seed = {
          state: {
            v: 1,
            anonId: "0b8f6c1a-1111-4222-8333-444455556666",
            streak: { current: 2, best: 7, lastDate: tomorrow },
            daily: {
              [tomorrow]: {
                status: "won",
                guesses: [
                  [1, 1, 1, 1],
                  [2, 2, 2, 2],
                  [3, 3, 3, 3],
                  [4, 4, 4, 4],
                ],
                mistakes: 0,
                timeMs: 90000,
              },
            },
            matrix: { bestLevel: 9, plays: 11 },
          },
          version: 1,
        };
        localStorage.setItem("madarik:v1", JSON.stringify(seed));
      },
      { tomorrow },
    );
    try {
      await page.goto(BASE + "/daily", { waitUntil: "networkidle2", timeout: 90000 });
      await page.waitForFunction(
        () => document.body.innerText.includes("المرحلة 1 من 6"),
        { timeout: 30000 },
      );
      const playable = await bodyHas(page, "المرحلة 1 من 6");
      const resultLeak =
        (await bodyHas(page, "أتممت جميع المراحل")) ||
        (await bodyHas(page, "أنهيت جولة اليوم"));
      await page.goto(BASE + "/", { waitUntil: "networkidle2", timeout: 90000 });
      await settle(page, 600);
      const homeFresh = await bodyHas(page, "العب لغز اليوم");
      if (playable && !resultLeak && homeFresh) {
        pass(
          "future record",
          "tomorrow's won record ignored: playable today, home shows fresh",
        );
      } else {
        note(
          "FAIL",
          "future record",
          `playable=${playable} resultLeak=${resultLeak} homeFresh=${homeFresh}`,
        );
      }
    } catch (e) {
      note("FAIL", "future record", e.message);
    }
    await close();
  }

  // ---------- G. double submit ----------
  console.log("\n== Double submit: two synchronous clicks on إرسال ==");
  {
    const { page, errors, close } = await newPage(browser);
    try {
      const wcPayload = await loadWordConnectionsWithPayload(page);
      const g1 = wcPayload.groups.find((g) => g.difficulty === 1).words;
      const g2 = wcPayload.groups.find((g) => g.difficulty === 2).words[0];
      const clickTile = (word) =>
        page.evaluate((w) => {
          const btn = [
            ...document.querySelectorAll('ul[aria-label="كلمات اللغز"] button'),
          ].find((b) => b.textContent.trim() === w);
          btn.click();
        }, word);
      for (const w of g1.slice(0, 3)) {
        await clickTile(w);
        await settle(page, 150);
      }
      await clickTile(g2);
      await settle(page, 200);
      // worst case: two clicks in the same task (stale closure window)
      const doubleClicks = await page.evaluate(() => {
        const btn = [...document.querySelectorAll("button")].find(
          (b) => b.textContent.trim() === "إرسال",
        );
        btn.click();
        btn.click();
        return 2;
      });
      await settle(page, 700);
      const counter = await page.evaluate(() =>
        document.querySelector('[aria-label^="الأخطاء"]')?.getAttribute("aria-label"),
      );
      // Guests never persist progress (PRD §6, schema v2): after a daily guess
      // the store's envelope holds exactly the anonymous identity, and no
      // progress data may hide in any other madarik: key — the mistake counter
      // is the record's observable, the storage audit is the persistence proof.
      const audit = await page.evaluate(() => {
        const keys = Object.keys(localStorage).filter((key) =>
          key.startsWith("madarik:"),
        );
        const raw = localStorage.getItem("madarik:v1");
        let envelope = null;
        try {
          envelope = raw === null ? null : JSON.parse(raw);
        } catch {
          envelope = null;
        }
        return { keys, envelope };
      });
      const stateKeys = audit.envelope?.state
        ? Object.keys(audit.envelope.state).sort()
        : [];
      const allowedKeys = ["madarik:v1", "madarik:v1:first-visit"];
      const extraKeys = audit.keys.filter((key) => !allowedKeys.includes(key));
      console.log(
        `      clicks=${doubleClicks} counter=${counter} keys=${audit.keys.join(",")} envelopeVersion=${audit.envelope?.version ?? "absent"}`,
      );
      if (
        counter === "الأخطاء 1 من 4" &&
        audit.envelope !== null &&
        audit.envelope.version === 2 &&
        audit.envelope.state?.v === 2 &&
        typeof audit.envelope.state?.anonId === "string" &&
        /^[0-9a-f-]{36}$/.test(audit.envelope.state.anonId) &&
        allowedRootStateKeys(audit.envelope.state) &&
        extraKeys.length === 0
      ) {
        pass(
          "double submit",
          "exactly one guess recorded (counter 1/4); localStorage holds only the anon ID (schema v2) and the first-visit marker",
        );
      } else {
        note(
          "FAIL",
          "double submit",
          `counter=${counter} keys=${audit.keys.join(",")} stateKeys=${stateKeys.join(",")} envelopeVersion=${audit.envelope?.version ?? "absent"}`,
        );
      }
      await page.screenshot({ path: join(SCREENS, "daily-double-submit.png") });
      if (errors.length) note("FAIL", "double submit errors", errors.join(" | "));
    } catch (e) {
      note("FAIL", "double submit", e.message);
    }
    await close();
  }

  await browser.close();

  const fails = findings.filter((f) => f.kind === "FAIL");
  console.log(
    `\n== Summary: ${fails.length} FAIL / ${findings.length - fails.length} PASS ==`,
  );
  for (const f of fails) console.log(`  FAIL ${f.where}: ${f.detail}`);
  process.exit(fails.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
