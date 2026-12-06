import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { MADARIK_DISCLAIMER } from "@/lib/disclaimer";
import { MADARIK_THEME_COLOR_LIGHT, getMadarikManifest } from "./manifest-config";

const projectRoot = fileURLToPath(new URL("../..", import.meta.url));

describe("getMadarikManifest", () => {
  it("configures Arabic RTL standalone mobile PWA metadata", () => {
    const manifest = getMadarikManifest();

    expect(manifest.name).toBe("مدارك");
    expect(manifest.short_name).toBe("مدارك");
    expect(manifest.description).toBe(MADARIK_DISCLAIMER);
    expect(manifest.dir).toBe("rtl");
    expect(manifest.lang).toBe("ar");
    expect(manifest.display).toBe("standalone");
    expect(manifest.orientation).toBe("portrait");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.theme_color).toBe(MADARIK_THEME_COLOR_LIGHT);
    expect(manifest.background_color).toBe(MADARIK_THEME_COLOR_LIGHT);
  });

  it("references existing 192, 512, and maskable PNG icon files under public/", () => {
    const manifest = getMadarikManifest();
    const icons = manifest.icons ?? [];

    expect(
      icons.some((icon) => icon.sizes === "192x192" && icon.purpose === "any"),
    ).toBe(true);
    expect(
      icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "any"),
    ).toBe(true);
    expect(
      icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "maskable"),
    ).toBe(true);

    for (const icon of icons) {
      const diskPath = join(projectRoot, "public", icon.src.replace(/^\//, ""));
      expect(existsSync(diskPath), `Missing icon file ${diskPath}`).toBe(true);
    }

    for (const shortcut of manifest.shortcuts ?? []) {
      for (const icon of shortcut.icons ?? []) {
        const diskPath = join(projectRoot, "public", icon.src.replace(/^\//, ""));
        expect(existsSync(diskPath), `Missing shortcut icon ${diskPath}`).toBe(true);
      }
    }
  });
});
