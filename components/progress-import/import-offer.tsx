"use client";

import dynamic from "next/dynamic";

import { useMadarikSession } from "@/lib/hooks/use-madarik-session";

const ImportOfferContent = dynamic(
  () => import("./import-offer-content").then((mod) => mod.ImportOfferContent),
  { ssr: false },
);

/**
 * Lightweight session gate for the one-time Phase 1 import offer (PRD §5.6).
 * Guests never download Phase 1 Zod schemas or `/api/import` helpers.
 */
export function ImportOffer() {
  const { user, isPending } = useMadarikSession();

  if (isPending || user === null) {
    return null;
  }

  return <ImportOfferContent />;
}
