#!/usr/bin/env node
/**
 * Generates Madarik brand icons:
 * - Browser tab favicons (`app/favicon.ico`, `app/icon.png`): the site's
 *   orbit-and-moon logo (`MadarikMark`) in indigo (#3e4783) on moon-sand (#fbfaf6).
 * - Mobile home-screen & PWA install icons (`app/apple-icon.png`, `public/icons/*`):
 *   the attached "مدارك" calligraphy logo (`scripts/icons/source-logo.png`).
 *
 * Uses headless Chrome (via puppeteer-core) + strict 8-bit RGBA PNG encoding
 * so Turbopack's ICO/PNG decoder always succeeds cleanly.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const SOURCE_PATH = join(HERE, "source-logo.png");

const ORBIT_INDIGO = "#3e4783";
const MOON_SAND_BG = "#fbfaf6";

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

/**
 * Packs PNG image buffers into a standard multi-size Windows ICO container
 * (modern Vista+ PNG-in-ICO format supported by all browsers without color loss).
 */
function packPngIco(entries) {
  const headerSize = 6;
  const dirEntrySize = 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  let offset = headerSize + dirEntrySize * entries.length;
  const dirBuffers = [];
  const imageBuffers = [];

  for (const { size, buffer } of entries) {
    const entry = Buffer.alloc(dirEntrySize);
    const dim = size >= 256 ? 0 : size;
    entry.writeUInt8(dim, 0);
    entry.writeUInt8(dim, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirBuffers.push(entry);
    imageBuffers.push(buffer);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...imageBuffers]);
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

/**
 * Encodes raw RGBA pixels into a strict 8-bit RGBA PNG (colorType = 6) so
 * Turbopack's ICO/PNG image decoder always accepts every frame.
 */
function encodeRgbaPng(width, height, rgbaBytes) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.writeUInt8(8, 8);
  ihdr.writeUInt8(6, 9);
  ihdr.writeUInt8(0, 10);
  ihdr.writeUInt8(0, 11);
  ihdr.writeUInt8(0, 12);

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgbaBytes.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

async function captureViewportAsRgbaPng(page, size, htmlContent) {
  await page.setViewport({
    width: size,
    height: size,
    deviceScaleFactor: 1,
  });
  await page.setContent(htmlContent, { waitUntil: "load" });

  const screenshotBase64 = Buffer.from(await page.screenshot({ type: "png" })).toString(
    "base64",
  );

  const rgbaArray = await page.evaluate(
    async (dataUrl, targetSize) => {
      const img = new Image();
      img.src = dataUrl;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = targetSize;
      canvas.height = targetSize;
      const ctx = canvas.getContext("2d", { alpha: true });
      if (!ctx) throw new Error("2D context unavailable");
      ctx.drawImage(img, 0, 0, targetSize, targetSize);
      return Array.from(ctx.getImageData(0, 0, targetSize, targetSize).data);
    },
    `data:image/png;base64,${screenshotBase64}`,
    size,
  );

  return encodeRgbaPng(size, size, Buffer.from(rgbaArray));
}

async function renderOrbitLogoPng(page, { size, strokeWidth, moonRadius, viewBoxPad }) {
  // Optical vertical center of MadarikMark (top 0.3, bottom 21.75 -> center 11.025).
  const minX = 12 - 12 - viewBoxPad;
  const minY = 11.025 - 12 - viewBoxPad;
  const span = 24 + viewBoxPad * 2;
  const iconPx = Math.round(size * 0.8);

  return captureViewportAsRgbaPng(
    page,
    size,
    `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: ${size}px;
        height: ${size}px;
        background: ${MOON_SAND_BG};
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }
      svg {
        display: block;
        width: ${iconPx}px;
        height: ${iconPx}px;
      }
    </style>
  </head>
  <body>
    <svg viewBox="${minX} ${minY} ${span} ${span}" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="8.5" stroke="${ORBIT_INDIGO}" stroke-width="${strokeWidth}" />
      <circle cx="12" cy="3.5" r="${moonRadius}" fill="${ORBIT_INDIGO}" />
    </svg>
  </body>
</html>`,
  );
}

async function renderWordmarkSquarePng(
  page,
  { croppedDataUrl, size, fillRatio, background },
) {
  const targetWidthPx = Math.round(size * fillRatio);
  return captureViewportAsRgbaPng(
    page,
    size,
    `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: ${size}px;
        height: ${size}px;
        background: ${background};
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }
      img {
        display: block;
        width: ${targetWidthPx}px;
        height: auto;
        image-rendering: -webkit-optimize-contrast;
      }
    </style>
  </head>
  <body>
    <img src="${croppedDataUrl}" alt="" />
  </body>
</html>`,
  );
}

async function main() {
  if (!existsSync(SOURCE_PATH)) {
    throw new Error(`Missing source logo at ${SOURCE_PATH}`);
  }

  const puppeteer = await loadPuppeteer();
  const executablePath = findChromeExecutable();
  const sourceBase64 = readFileSync(SOURCE_PATH).toString("base64");
  const sourceDataUrl = `data:image/png;base64,${sourceBase64}`;

  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();

    // 1. Browser tab favicons from MadarikMark (orbit + moon in #3e4783 on #fbfaf6).
    const ico16 = await renderOrbitLogoPng(page, {
      size: 16,
      strokeWidth: 3.1,
      moonRadius: 3.6,
      viewBoxPad: 0.6,
    });
    const ico32 = await renderOrbitLogoPng(page, {
      size: 32,
      strokeWidth: 2.8,
      moonRadius: 3.4,
      viewBoxPad: 0.8,
    });
    const ico48 = await renderOrbitLogoPng(page, {
      size: 48,
      strokeWidth: 2.6,
      moonRadius: 3.25,
      viewBoxPad: 1.0,
    });

    const icoBuffer = packPngIco([
      { size: 16, buffer: ico16 },
      { size: 32, buffer: ico32 },
      { size: 48, buffer: ico48 },
    ]);
    writeFileSync(join(ROOT, "app", "favicon.ico"), icoBuffer);
    console.log(
      `Wrote ${join(ROOT, "app", "favicon.ico")} (${icoBuffer.length} bytes)`,
    );

    const appIcon = await renderOrbitLogoPng(page, {
      size: 512,
      strokeWidth: 2.5,
      moonRadius: 3.2,
      viewBoxPad: 1.4,
    });
    writeFileSync(join(ROOT, "app", "icon.png"), appIcon);
    console.log(`Wrote ${join(ROOT, "app", "icon.png")} (${appIcon.length} bytes)`);

    // 2. Mobile home-screen & PWA install icons from attached wordmark logo.
    const { croppedDataUrl, width, height } = await page.evaluate(async (dataUrl) => {
      const img = new Image();
      img.src = dataUrl;
      await img.decode();

      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("2D context unavailable");
      ctx.drawImage(img, 0, 0);

      const {
        data,
        width: w,
        height: h,
      } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let minX = w;
      let minY = h;
      let maxX = -1;
      let maxY = -1;

      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const idx = (y * w + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          if (a > 10 && (r < 238 || g < 238 || b < 238)) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX < minX || maxY < minY) {
        throw new Error("Could not detect non-white artwork bounds");
      }

      const cropW = maxX - minX + 1;
      const cropH = maxY - minY + 1;
      const cropCanvas = document.createElement("canvas");
      cropCanvas.width = cropW;
      cropCanvas.height = cropH;
      const cropCtx = cropCanvas.getContext("2d");
      if (!cropCtx) throw new Error("Crop 2D context unavailable");

      const cropData = cropCtx.createImageData(cropW, cropH);
      const bgLevel = 249;
      for (let y = 0; y < cropH; y += 1) {
        for (let x = 0; x < cropW; x += 1) {
          const srcIdx = ((minY + y) * w + (minX + x)) * 4;
          const dstIdx = (y * cropW + x) * 4;
          const lum = (data[srcIdx] + data[srcIdx + 1] + data[srcIdx + 2]) / 3;
          const alpha =
            lum >= 246
              ? 0
              : Math.max(
                  0,
                  Math.min(255, Math.round(((bgLevel - lum) / bgLevel) * 255)),
                );
          cropData.data[dstIdx] = 0;
          cropData.data[dstIdx + 1] = 0;
          cropData.data[dstIdx + 2] = 0;
          cropData.data[dstIdx + 3] = alpha;
        }
      }
      cropCtx.putImageData(cropData, 0, 0);

      return {
        croppedDataUrl: cropCanvas.toDataURL("image/png"),
        width: cropW,
        height: cropH,
      };
    }, sourceDataUrl);

    console.log(`Detected wordmark artwork bounds: ${width}x${height}`);

    const background = "#ffffff";
    const pwaTargets = [
      { out: join(ROOT, "app", "apple-icon.png"), size: 180, fillRatio: 0.74 },
      {
        out: join(ROOT, "public", "icons", "icon-192x192.png"),
        size: 192,
        fillRatio: 0.74,
      },
      {
        out: join(ROOT, "public", "icons", "icon-512x512.png"),
        size: 512,
        fillRatio: 0.74,
      },
      {
        out: join(ROOT, "public", "icons", "icon-maskable-512x512.png"),
        size: 512,
        fillRatio: 0.64,
      },
    ];

    mkdirSync(join(ROOT, "public", "icons"), { recursive: true });

    for (const target of pwaTargets) {
      const png = await renderWordmarkSquarePng(page, {
        croppedDataUrl,
        size: target.size,
        fillRatio: target.fillRatio,
        background,
      });
      writeFileSync(target.out, png);
      console.log(`Wrote ${target.out} (${png.length} bytes)`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
