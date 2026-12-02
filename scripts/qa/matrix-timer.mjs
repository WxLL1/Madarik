#!/usr/bin/env node
// M10.5 timer QA: background-tab throttling behaviour of the matrix reveal
// timer, against a production server (next start).
//
//   node scripts/qa/matrix-timer.mjs [baseUrl]
//
// The contract (task 7.3): a background tab may fire the reveal timeout LATE —
// the reveal never ends early, and the game continues correctly afterwards.
// Pass 1 (natural): every reveal schedules exactly one 2000ms timer, fires at
// >= its delay, and each reveal->input flip is caused by exactly one firing.
// Pass 2 (late-fire simulation): the 2000ms timer is forced 3s late (what a
// throttled hidden tab does); the reveal must hold the lit pattern the whole
// time, the input phase must arrive late-not-early, and the level must still
// complete. Pass 3 (real lifecycle freeze): CDP Page.setWebLifecycleState
// frozen mid-reveal, held, then reactivated — same assertions.
import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const BASE = argv.find((a) => !a.startsWith("--")) ?? "http://localhost:3100";
const SCREENS = join(HERE, "..", "..", ".next", "qa-screens");
const REVEAL_MS = 2000;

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
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    if (text.includes("429")) return;
    errors.push(`console: ${text}`);
  });
  return { page, errors, close: () => context.close() };
}

/**
 * Timer + phase instrumentation, installed before app code. Timer events are
 * filtered to the reveal duration; phase flips come from a MutationObserver on
 * the grid roles, so flip times are exact rather than poll-granular.
 */
const INSTRUMENT = (revealMs, extraDelay) => {
  window.__timerLog = [];
  window.__phases = [];
  const nativeSet = window.setTimeout.bind(window);
  const nativeClear = window.clearTimeout.bind(window);
  window.setTimeout = (fn, delay, ...rest) => {
    const scheduled = performance.now();
    const isReveal = delay === revealMs;
    const entry = {
      kind: "schedule",
      delay,
      at: Math.round(scheduled),
      extra: isReveal ? extraDelay : 0,
    };
    window.__timerLog.push(entry);
    const wrapped = (...args) => {
      entry.kind = "fire";
      entry.firedAt = Math.round(performance.now());
      entry.delta = Math.round(performance.now() - scheduled);
      return fn(...args);
    };
    const effective = isReveal ? delay + extraDelay : delay;
    const handle = nativeSet(wrapped, effective, ...rest);
    entry.handle = handle;
    return handle;
  };
  window.clearTimeout = (handle) => {
    const entry = window.__timerLog.find(
      (e) => e.kind === "schedule" && e.handle === handle,
    );
    if (entry) {
      entry.kind = "clear";
      entry.at = Math.round(performance.now());
    }
    return nativeClear(handle);
  };
  const record = (state) => {
    const last = window.__phases[window.__phases.length - 1];
    if (!last || last.state !== state) {
      window.__phases.push({ state, at: Math.round(performance.now()) });
    }
  };
  const startObserver = () => {
    new MutationObserver(() => {
      record(
        document.querySelector(
          'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
        )
          ? "input"
          : document.querySelector('div[role="img"][aria-label^="لوحة المستوى"]')
            ? "reveal"
            : "none",
      );
    }).observe(document.body, { subtree: true, childList: true });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObserver, { once: true });
  } else {
    startObserver();
  }
};

const PHASE_SNAPSHOT = () => ({
  timers: window.__timerLog.filter((e) => e.delay === 2000),
  phases: window.__phases,
  text: document.body.innerText.slice(0, 120).replace(/\s+/g, " "),
});

async function startGame(page) {
  await page.goto(BASE + "/matrix", { waitUntil: "networkidle2", timeout: 90000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll("button")].some((b) =>
        b.textContent.includes("ابدأ اللعب"),
      ),
    { timeout: 30000 },
  );
  await page.evaluate(() => {
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent.includes("ابدأ اللعب"))
      .click();
  });
}

async function waitForPhase(page, phase, timeoutMs = 20000) {
  await page.waitForFunction(
    (phase) => {
      if (phase === "input") {
        return !!document.querySelector(
          'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
        );
      }
      return !!document.querySelector('div[role="img"][aria-label^="لوحة المستوى"]');
    },
    { timeout: timeoutMs },
    phase,
  );
}

async function litIndices(page) {
  return page.evaluate(() => {
    const grid = document.querySelector('div[role="img"][aria-label^="لوحة المستوى"]');
    return [...grid.children]
      .map((c, i) => (c.className.includes("bg-primary") ? i : -1))
      .filter((i) => i >= 0);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Plays the current level correctly: waits out the reveal, clicks the lit tiles. */
async function playLevelCorrectly(page) {
  await waitForPhase(page, "reveal");
  const lit = await litIndices(page);
  await waitForPhase(page, "input");
  for (const i of lit) {
    await page.evaluate((i) => {
      const grid = document.querySelector(
        'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
      );
      grid.querySelectorAll("button")[i].click();
    }, i);
    await sleep(250);
  }
}

async function main() {
  mkdirSync(SCREENS, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
  const EXTRA = 3000;

  // ---------- Pass 1: natural timing ----------
  console.log("\n== Pass 1: natural reveal timing ==");
  {
    const { page, close } = await newPage(browser);
    await page.evaluateOnNewDocument(INSTRUMENT, REVEAL_MS, 0);
    try {
      await startGame(page);
      // three correct levels: every reveal keeps the one-timer contract
      await playLevelCorrectly(page);
      await playLevelCorrectly(page);
      await playLevelCorrectly(page);
      const snap2 = await page.evaluate(PHASE_SNAPSHOT);
      const fires2 = snap2.timers.filter((e) => e.kind === "fire");
      const clears2 = snap2.timers.filter((e) => e.kind === "clear");
      const firstInput = snap2.phases.find((p) => p.state === "input");
      console.log(
        `      after 3 levels: fires=${fires2.length} clears=${clears2.length} phases=${snap2.phases.map((p) => p.state).join("->")}`,
      );
      if (firstInput && firstInput.at < REVEAL_MS) {
        note("FAIL", "natural", `first input phase arrived early: ${firstInput.at}ms`);
      }
      const inputFlips = snap2.phases.filter((p) => p.state === "input").length;
      if (fires2.length !== inputFlips) {
        note(
          "FAIL",
          "natural hygiene",
          `fires (${fires2.length}) != input flips (${inputFlips})`,
        );
      } else {
        pass(
          "natural hygiene",
          `${inputFlips} input flips, ${fires2.length} single fires, ${clears2.length} explicit clears, first flip at ${firstInput?.at}ms`,
        );
      }
      const early = fires2.filter((e) => e.delta < REVEAL_MS);
      if (early.length)
        note("FAIL", "natural hygiene", `${early.length} timer(s) fired early`);
    } catch (e) {
      note("FAIL", "natural", e.message);
    }
    await close();
  }

  // ---------- Pass 2: late-fire simulation (throttled hidden tab) ----------
  console.log(`\n== Pass 2: late-fire simulation (+${EXTRA}ms on the reveal timer) ==`);
  {
    const { page, close } = await newPage(browser);
    await page.evaluateOnNewDocument(INSTRUMENT, REVEAL_MS, EXTRA);
    try {
      await startGame(page);
      await waitForPhase(page, "reveal");
      // capture the lit pattern during the reveal, before it hides
      const lit = await litIndices(page);
      // mid-extended-reveal: the pattern must still be on display
      await sleep(REVEAL_MS + 1500);
      const stillReveal = await page.evaluate(
        () => !!document.querySelector('div[role="img"][aria-label^="لوحة المستوى"]'),
      );
      if (!stillReveal) {
        note("FAIL", "late-fire", "reveal ended before the (delayed) timer fired");
      }
      await page.screenshot({ path: join(SCREENS, "matrix-late-reveal-holding.png") });
      await waitForPhase(page, "input", 20000);
      const snap = await page.evaluate(PHASE_SNAPSHOT);
      const fire = snap.timers.find((e) => e.kind === "fire");
      const inputPhase = snap.phases.find((p) => p.state === "input");
      console.log(`      phases: ${JSON.stringify(snap.phases)}`);
      console.log(
        `      reveal timer fired at ${fire?.delta}ms (scheduled ${REVEAL_MS}ms + ${EXTRA}ms simulated throttle)`,
      );
      const expectedMin = REVEAL_MS + EXTRA - 100;
      if (inputPhase && inputPhase.at < expectedMin) {
        note(
          "FAIL",
          "late-fire",
          `input arrived at ${inputPhase.at}ms, expected >= ${expectedMin}ms`,
        );
      } else if (fire && fire.delta < expectedMin) {
        note(
          "FAIL",
          "late-fire",
          `timer fired at ${fire.delta}ms, expected >= ${expectedMin}ms`,
        );
      } else {
        pass(
          "late-fire",
          `reveal held through the throttle; input at ${inputPhase?.at}ms, late not early`,
        );
      }
      // the game continues correctly after the late flip
      for (const i of lit) {
        await page.evaluate((i) => {
          const grid = document.querySelector(
            'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
          );
          grid.querySelectorAll("button")[i].click();
        }, i);
        await sleep(250);
      }
      await page.waitForFunction(
        () => document.body.innerText.includes("إجابة صحيحة"),
        { timeout: 15000 },
      );
      pass(
        "late-fire continuation",
        "correct selection after the late flip advanced to level 2",
      );
      await page.screenshot({ path: join(SCREENS, "matrix-late-fire-level2.png") });
    } catch (e) {
      note("FAIL", "late-fire", e.message);
    }
    await close();
  }

  // ---------- Pass 3: real lifecycle freeze (CDP) ----------
  console.log("\n== Pass 3: CDP lifecycle freeze mid-reveal ==");
  {
    const { page, close } = await newPage(browser);
    await page.evaluateOnNewDocument(INSTRUMENT, REVEAL_MS, 0);
    const cdp = await page.createCDPSession();
    let freezeSupported = true;
    try {
      await startGame(page);
      await waitForPhase(page, "reveal");
      // capture the lit pattern during the reveal, before the freeze hides it
      const lit = await litIndices(page);
      await sleep(400);
      try {
        await cdp.send("Page.setWebLifecycleState", { state: "frozen" });
      } catch {
        freezeSupported = false;
        console.log(
          "      Page.setWebLifecycleState unavailable in this Chrome — skipping the freeze pass",
        );
      }
      if (freezeSupported) {
        await sleep(3000); // held frozen — Node-side sleep: page JS is paused
        await cdp.send("Page.setWebLifecycleState", { state: "active" });
        await waitForPhase(page, "input", 20000);
        const snap = await page.evaluate(PHASE_SNAPSHOT);
        const fire = snap.timers.find((e) => e.kind === "fire");
        const inputPhase = snap.phases.find((p) => p.state === "input");
        console.log(
          `      phases: ${JSON.stringify(snap.phases)}; timer fired at ${fire?.delta}ms after reactivation`,
        );
        if (inputPhase && inputPhase.at < REVEAL_MS) {
          note("FAIL", "freeze", `input arrived at ${inputPhase.at}ms — early`);
        } else {
          pass(
            "freeze",
            `late fire after reactivation: input at ${inputPhase?.at}ms (>= ${REVEAL_MS}ms)`,
          );
        }
        for (const i of lit) {
          await page.evaluate((i) => {
            const grid = document.querySelector(
              'div[role="group"][aria-label="اختر البلاطات التي تتذكرها"]',
            );
            grid.querySelectorAll("button")[i].click();
          }, i);
          await sleep(250);
        }
        await page.waitForFunction(
          () => document.body.innerText.includes("إجابة صحيحة"),
          { timeout: 15000 },
        );
        pass(
          "freeze continuation",
          "level completed after a frozen-then-reactivated reveal",
        );
      }
    } catch (e) {
      note("FAIL", "freeze", freezeSupported ? e.message : e.message);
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
