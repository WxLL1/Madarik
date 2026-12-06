import type { MetadataRoute } from "next";

import { getMadarikManifest } from "@/lib/pwa/manifest-config";

export default function manifest(): MetadataRoute.Manifest {
  return getMadarikManifest();
}
