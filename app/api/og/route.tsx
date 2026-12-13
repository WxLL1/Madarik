import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { connection } from "next/server";

import { getDailyCacheHeaders } from "@/lib/api/daily";
import {
  createGameErrorResponse,
  createRateLimitErrorResponse,
} from "@/lib/api/game-errors";
import { DistributedRateLimiter, getRateLimitKey } from "@/lib/api/ip-rate-limit";
import { getCachedLogicBaseCatalog } from "@/lib/api/public-cache";
import { logServerError } from "@/lib/api/server-log";
import type { DailyStageDifficulty, DailyStageGame } from "@/lib/game/daily-bundle";
import { getRiyadhToday } from "@/lib/game/riyadh-date";
import {
  buildOgCardModel,
  parseOgQuery,
  tokenizeRtlForSatori,
  type OgCardKind,
  type OgCardModel,
  type OgLogicPuzzleMeta,
} from "@/lib/og/og-cards";

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const STATIC_OG_CACHE_CONTROL =
  "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800";

const ogRateLimiter = new DistributedRateLimiter("og_image", 120, 60_000);

const COLORS = {
  bg: "#fbfaf6",
  card: "#ffffff",
  border: "#e5e3da",
  ink: "#27293b",
  muted: "#575b72",
  primary: "#3e4783",
  primarySoft: "#eef0f8",
  primaryBorder: "#c8cde4",
  d1: "#e2b93b",
  d1Soft: "#fbf3d5",
  d1Ink: "#5e460d",
  d2: "#1f845a",
  d2Soft: "#e2f5ec",
  d2Ink: "#135238",
  d3: "#1d6ec2",
  d3Soft: "#e3effb",
  d3Ink: "#144985",
  d4: "#843ec4",
} as const;

const DIFFICULTY_STYLES: Readonly<
  Record<
    DailyStageDifficulty,
    { readonly bg: string; readonly ink: string; readonly dot: string }
  >
> = {
  easy: { bg: COLORS.d1Soft, ink: COLORS.d1Ink, dot: COLORS.d1 },
  medium: { bg: COLORS.d2Soft, ink: COLORS.d2Ink, dot: COLORS.d2 },
  hard: { bg: COLORS.d3Soft, ink: COLORS.d3Ink, dot: COLORS.d3 },
};

interface LoadedOgFonts {
  readonly regular: Buffer;
  readonly bold: Buffer;
}

let cachedFontsPromise: Promise<LoadedOgFonts> | null = null;

function loadOgFonts(): Promise<LoadedOgFonts> {
  if (cachedFontsPromise === null) {
    cachedFontsPromise = Promise.all([
      readFile(
        join(process.cwd(), "lib", "og", "fonts", "IBMPlexSansArabic-Regular.ttf"),
      ),
      readFile(join(process.cwd(), "lib", "og", "fonts", "IBMPlexSansArabic-Bold.ttf")),
    ]).then(([regular, bold]) => ({ regular, bold }));
  }
  return cachedFontsPromise;
}

/**
 * Renders any Arabic or mixed RTL string word-by-word inside a `row-reverse`
 * flex container so Satori orders words right-to-left while OpenType shapes
 * every individual Arabic word accurately.
 */
function RtlText({
  text,
  fontSize,
  fontWeight = 400,
  color = COLORS.ink,
  lineHeight = 1.5,
  justifyContent = "flex-start",
  fullWidth = false,
}: {
  readonly text: string;
  readonly fontSize: number;
  readonly fontWeight?: 400 | 700;
  readonly color?: string;
  readonly lineHeight?: number;
  readonly justifyContent?: "flex-start" | "center" | "flex-end";
  readonly fullWidth?: boolean;
}) {
  const words = tokenizeRtlForSatori(text);
  const columnGap = Math.max(5, Math.round(fontSize * 0.28));

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row-reverse",
        flexWrap: "wrap",
        alignItems: "baseline",
        justifyContent,
        columnGap,
        rowGap: Math.round(fontSize * 0.14),
        ...(fullWidth ? { width: "100%" } : {}),
      }}
    >
      {words.map((word, idx) => {
        if (word.leading.length === 0 && word.trailing.length === 0) {
          return (
            <span
              key={`${idx}-${word.core}`}
              style={{
                fontSize,
                fontWeight,
                color,
                lineHeight,
                flexShrink: 0,
              }}
            >
              {word.core}
            </span>
          );
        }

        return (
          <div
            key={`${idx}-${word.core}`}
            style={{
              display: "flex",
              flexDirection: "row-reverse",
              alignItems: "baseline",
              flexShrink: 0,
            }}
          >
            {word.leading.map((ch, i) => (
              <span key={`l-${i}`} style={{ fontSize, fontWeight, color, lineHeight }}>
                {ch}
              </span>
            ))}
            <span style={{ fontSize, fontWeight, color, lineHeight }}>{word.core}</span>
            {word.trailing.map((ch, i) => (
              <span key={`t-${i}`} style={{ fontSize, fontWeight, color, lineHeight }}>
                {ch}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function BrandLockup() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row-reverse",
        alignItems: "center",
        gap: 14,
      }}
    >
      <svg
        width="50"
        height="50"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="12" cy="12" r="8.5" stroke={COLORS.primary} strokeWidth="2.5" />
        <circle cx="12" cy="3.5" r="3.2" fill={COLORS.primary} />
      </svg>
      <span
        style={{
          fontSize: 34,
          fontWeight: 700,
          color: COLORS.ink,
          lineHeight: 1.4,
        }}
      >
        مدارك
      </span>
    </div>
  );
}

function StageGameGlyph({
  game,
  stroke,
}: {
  readonly game: DailyStageGame;
  readonly stroke: string;
}) {
  switch (game) {
    case "word_connections":
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <rect
            x="3"
            y="3"
            width="8"
            height="8"
            rx="2"
            stroke={stroke}
            strokeWidth="2"
          />
          <rect
            x="13"
            y="3"
            width="8"
            height="8"
            rx="2"
            stroke={stroke}
            strokeWidth="2"
          />
          <rect
            x="3"
            y="13"
            width="8"
            height="8"
            rx="2"
            stroke={stroke}
            strokeWidth="2"
          />
          <rect
            x="13"
            y="13"
            width="8"
            height="8"
            rx="2"
            stroke={stroke}
            strokeWidth="2"
          />
        </svg>
      );
    case "matrix":
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <rect x="3" y="3" width="5" height="5" rx="1" fill={stroke} />
          <rect
            x="9.5"
            y="3"
            width="5"
            height="5"
            rx="1"
            stroke={stroke}
            strokeWidth="1.8"
          />
          <rect
            x="16"
            y="3"
            width="5"
            height="5"
            rx="1"
            stroke={stroke}
            strokeWidth="1.8"
          />
          <rect
            x="3"
            y="9.5"
            width="5"
            height="5"
            rx="1"
            stroke={stroke}
            strokeWidth="1.8"
          />
          <rect x="9.5" y="9.5" width="5" height="5" rx="1" fill={stroke} />
          <rect
            x="16"
            y="9.5"
            width="5"
            height="5"
            rx="1"
            stroke={stroke}
            strokeWidth="1.8"
          />
          <rect
            x="3"
            y="16"
            width="5"
            height="5"
            rx="1"
            stroke={stroke}
            strokeWidth="1.8"
          />
          <rect
            x="9.5"
            y="16"
            width="5"
            height="5"
            rx="1"
            stroke={stroke}
            strokeWidth="1.8"
          />
          <rect x="16" y="16" width="5" height="5" rx="1" fill={stroke} />
        </svg>
      );
    case "sudoku":
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="3"
            stroke={stroke}
            strokeWidth="2"
          />
          <path d="M9 3V21M15 3V21M3 9H21M3 15H21" stroke={stroke} strokeWidth="1.8" />
        </svg>
      );
    case "logic_grid":
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="3"
            stroke={stroke}
            strokeWidth="2"
          />
          <path
            d="M7.5 12.5L10.5 15.5L16.5 9.5"
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "n_back":
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path
            d="M3 12A9 9 0 1 0 6 5.3L3 8"
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M3 3V8H8"
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "reverse_recall":
      return (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path
            d="M7 16L3 12L7 8"
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M3 12H16C18.8 12 21 9.8 21 7"
            stroke={stroke}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

function GameVisualBadge({
  kind,
}: {
  readonly kind: Exclude<OgCardKind, "brand" | "daily">;
}) {
  if (kind === "word_connections") {
    const colors = [COLORS.d1, COLORS.d2, COLORS.d3, COLORS.d4];
    return (
      <div style={{ display: "flex", flexDirection: "row-reverse", gap: 10 }}>
        {colors.map((bg) => (
          <div
            key={bg}
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: bg,
            }}
          />
        ))}
      </div>
    );
  }

  if (kind === "speed_blitz") {
    return (
      <div
        style={{
          display: "flex",
          padding: "8px 20px",
          borderRadius: 999,
          background: COLORS.primary,
        }}
      >
        <RtlText
          text="90 ثانية"
          fontSize={24}
          fontWeight={700}
          color="#ffffff"
          lineHeight={1.4}
        />
      </div>
    );
  }

  if (kind === "roots") {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 64,
          height: 64,
          borderRadius: 16,
          background: COLORS.primarySoft,
          border: `2px solid ${COLORS.primaryBorder}`,
        }}
      >
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="5" r="2.5" stroke={COLORS.primary} strokeWidth="2" />
          <circle cx="6" cy="18" r="2.5" stroke={COLORS.primary} strokeWidth="2" />
          <circle cx="12" cy="18" r="2.5" stroke={COLORS.primary} strokeWidth="2" />
          <circle cx="18" cy="18" r="2.5" stroke={COLORS.primary} strokeWidth="2" />
          <path
            d="M12 7.5V15.5M12 11H6V15.5M12 11H18V15.5"
            stroke={COLORS.primary}
            strokeWidth="2"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: 64,
        height: 64,
        borderRadius: 16,
        background: COLORS.primarySoft,
        border: `2px solid ${COLORS.primaryBorder}`,
      }}
    >
      <StageGameGlyph game={kind} stroke={COLORS.primary} />
    </div>
  );
}

function OgCardView({ model }: { readonly model: OgCardModel }) {
  if (model.kind === "brand") {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "52px 60px",
          background: COLORS.bg,
          fontFamily: "IBM Plex Sans Arabic",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "row-reverse",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <BrandLockup />
          <div style={{ display: "flex", flexDirection: "row-reverse", gap: 12 }}>
            {[COLORS.d1, COLORS.d2, COLORS.d3, COLORS.d4].map((bg) => (
              <div
                key={bg}
                style={{ width: 48, height: 48, borderRadius: 12, background: bg }}
              />
            ))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: 18,
            padding: "40px 44px",
            borderRadius: 24,
            background: COLORS.card,
            border: `2px solid ${COLORS.border}`,
          }}
        >
          <RtlText
            text={model.subtitle}
            fontSize={40}
            fontWeight={700}
            color={COLORS.ink}
            lineHeight={1.45}
            fullWidth
          />
          <RtlText
            text="تحدٍّ ذهني ترفيهي قصير، جديد كل يوم، بالعربية الفصحى"
            fontSize={24}
            fontWeight={400}
            color={COLORS.muted}
            lineHeight={1.55}
            fullWidth
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "row-reverse",
            gap: 14,
            flexWrap: "wrap",
          }}
        >
          {model.pills.map((pillText, idx) => (
            <div
              key={idx}
              style={{
                display: "flex",
                padding: "10px 20px",
                borderRadius: 999,
                background: idx < 2 ? COLORS.primarySoft : "#f4f2eb",
                border: `1.5px solid ${idx < 2 ? COLORS.primaryBorder : COLORS.border}`,
              }}
            >
              <RtlText
                text={pillText}
                fontSize={20}
                fontWeight={700}
                color={idx < 2 ? COLORS.primary : COLORS.ink}
                lineHeight={1.4}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (model.kind === "daily") {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "46px 56px",
          background: COLORS.bg,
          fontFamily: "IBM Plex Sans Arabic",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "row-reverse",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <BrandLockup />
          <div
            style={{
              display: "flex",
              padding: "8px 20px",
              borderRadius: 999,
              background: COLORS.primarySoft,
              border: `1.5px solid ${COLORS.primaryBorder}`,
            }}
          >
            <RtlText
              text="تحدٍّ يومي مشترك · 6 مراحل"
              fontSize={22}
              fontWeight={700}
              color={COLORS.primary}
              lineHeight={1.4}
            />
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "row-reverse",
              alignItems: "center",
              gap: 18,
            }}
          >
            <RtlText
              text="لغز اليوم"
              fontSize={54}
              fontWeight={700}
              color={COLORS.ink}
              lineHeight={1.35}
            />
            {model.puzzleNumber !== null && (
              <span
                style={{
                  padding: "4px 20px",
                  borderRadius: 14,
                  background: COLORS.primary,
                  color: "#ffffff",
                  fontSize: 40,
                  fontWeight: 700,
                  lineHeight: 1.35,
                }}
              >
                #{model.puzzleNumber}
              </span>
            )}
          </div>
          <RtlText
            text={`ستّ مراحل متوازنة تجمع ألعاب مدارك كل يوم · ${model.puzzleDate}`}
            fontSize={24}
            fontWeight={400}
            color={COLORS.muted}
            lineHeight={1.5}
            fullWidth
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "row-reverse",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          {model.stages.map((stage) => {
            const diffStyle = DIFFICULTY_STYLES[stage.difficulty];
            return (
              <div
                key={stage.stageIndex}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "16px 10px",
                  borderRadius: 18,
                  background: COLORS.card,
                  border: `2px solid ${COLORS.border}`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexDirection: "row-reverse",
                    alignItems: "center",
                    justifyContent: "space-between",
                    width: "100%",
                    paddingLeft: 4,
                    paddingRight: 4,
                  }}
                >
                  <span
                    style={{
                      fontSize: 18,
                      fontWeight: 700,
                      color: COLORS.muted,
                    }}
                  >
                    {stage.stageNumber}
                  </span>
                  <span
                    style={{
                      padding: "2px 10px",
                      borderRadius: 999,
                      background: diffStyle.bg,
                      color: diffStyle.ink,
                      fontSize: 16,
                      fontWeight: 700,
                    }}
                  >
                    {stage.difficultyLabel}
                  </span>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 48,
                    height: 48,
                    borderRadius: 12,
                    background: COLORS.primarySoft,
                  }}
                >
                  <StageGameGlyph game={stage.game} stroke={COLORS.primary} />
                </div>

                <RtlText
                  text={stage.gameLabel}
                  fontSize={16}
                  fontWeight={700}
                  color={COLORS.ink}
                  lineHeight={1.4}
                  justifyContent="center"
                  fullWidth
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "50px 58px",
        background: COLORS.bg,
        fontFamily: "IBM Plex Sans Arabic",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "row-reverse",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <BrandLockup />
        <GameVisualBadge kind={model.kind} />
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 16,
          padding: "36px 42px",
          borderRadius: 24,
          background: COLORS.card,
          border: `2px solid ${COLORS.border}`,
        }}
      >
        <div
          style={{
            display: "flex",
            padding: "6px 18px",
            borderRadius: 999,
            background: COLORS.primarySoft,
            border: `1.5px solid ${COLORS.primaryBorder}`,
          }}
        >
          <RtlText
            text={model.badge}
            fontSize={20}
            fontWeight={700}
            color={COLORS.primary}
            lineHeight={1.4}
          />
        </div>

        <RtlText
          text={model.title}
          fontSize={50}
          fontWeight={700}
          color={COLORS.ink}
          lineHeight={1.35}
          fullWidth
        />

        <RtlText
          text={model.subtitle}
          fontSize={23}
          fontWeight={400}
          color={COLORS.muted}
          lineHeight={1.55}
          fullWidth
        />
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "row-reverse",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "row-reverse",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          {model.pills.map((pillText, idx) => (
            <div
              key={idx}
              style={{
                display: "flex",
                padding: "8px 18px",
                borderRadius: 999,
                background: "#f4f2eb",
                border: `1.5px solid ${COLORS.border}`,
              }}
            >
              <RtlText
                text={pillText}
                fontSize={19}
                fontWeight={700}
                color={COLORS.ink}
                lineHeight={1.4}
              />
            </div>
          ))}
        </div>

        <RtlText
          text="منصّة عربية للتحدّيات الذهنية اليومية"
          fontSize={18}
          fontWeight={400}
          color={COLORS.muted}
          lineHeight={1.45}
        />
      </div>
    </div>
  );
}

async function resolveLogicPuzzleMeta(
  puzzleId: number,
): Promise<OgLogicPuzzleMeta | null> {
  try {
    const catalog = await getCachedLogicBaseCatalog();
    const match = catalog.find((item) => item.id === puzzleId);
    if (!match) {
      return null;
    }
    return {
      id: match.id,
      size: match.size,
      title: match.title,
    };
  } catch (error) {
    logServerError(
      { event: "og_logic_catalog_lookup_failed", route: "/api/og" },
      error,
    );
    return null;
  }
}

export async function GET(request: Request): Promise<Response> {
  await connection();

  const rateLimit = await ogRateLimiter.consume(
    `ip:${getRateLimitKey(request.headers)}`,
  );
  if (!rateLimit.allowed) {
    return createRateLimitErrorResponse(rateLimit.retryAfterSeconds);
  }

  const query = parseOgQuery(new URL(request.url).searchParams);
  if (query === null) {
    return createGameErrorResponse("INVALID_PAYLOAD");
  }

  const now = new Date();
  const riyadhToday = getRiyadhToday(now);
  const launchDate = process.env.MADARIK_LAUNCH_DATE;
  const logicPuzzle =
    query.kind === "logic_grid" && query.logicPuzzleId !== null
      ? await resolveLogicPuzzleMeta(query.logicPuzzleId)
      : null;

  const model = buildOgCardModel({
    query,
    riyadhToday,
    launchDate,
    logicPuzzle,
  });

  const fonts = await loadOgFonts();
  const cacheHeaders =
    query.kind === "daily"
      ? getDailyCacheHeaders(now)
      : { "Cache-Control": STATIC_OG_CACHE_CONTROL };

  return new ImageResponse(<OgCardView model={model} />, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts: [
      {
        name: "IBM Plex Sans Arabic",
        data: fonts.regular,
        style: "normal",
        weight: 400,
      },
      {
        name: "IBM Plex Sans Arabic",
        data: fonts.bold,
        style: "normal",
        weight: 700,
      },
    ],
    headers: cacheHeaders,
  });
}
