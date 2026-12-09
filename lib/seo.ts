import type { Metadata } from "next";

import { OPEN_GRAPH_IMAGE_ALT, pageOpenGraph } from "@/lib/open-graph";

export interface PageOgImageInput {
  readonly url: string;
  readonly width?: number;
  readonly height?: number;
  readonly alt?: string;
}

export interface BuildPageMetadataInput {
  readonly title?: Metadata["title"];
  readonly description: string;
  readonly path: string;
  readonly ogTitle?: string;
  readonly ogDescription?: string;
  readonly ogImage?: PageOgImageInput;
  readonly robots?: Metadata["robots"];
  readonly includeCanonical?: boolean;
}

function resolvePlainTitle(title: Metadata["title"] | undefined): string {
  if (typeof title === "string") {
    return title;
  }
  if (title !== undefined && title !== null && typeof title === "object") {
    if ("absolute" in title && typeof title.absolute === "string") {
      return title.absolute;
    }
    if ("default" in title && typeof title.default === "string") {
      return title.default;
    }
  }
  return "مدارك";
}

export const NOINDEX_ROBOTS: NonNullable<Metadata["robots"]> = {
  index: false,
  follow: false,
};

/**
 * Shared metadata builder for Madarik pages: attaches self-referencing
 * canonicals on indexable routes, consistent Arabic Open Graph fields, and
 * explicit noindex directives on private/auth routes.
 */
export function buildPageMetadata(input: BuildPageMetadataInput): Metadata {
  const ogTitle = input.ogTitle ?? resolvePlainTitle(input.title);
  const ogDescription = input.ogDescription ?? input.description;

  const metadata: Metadata = {
    ...(input.title !== undefined ? { title: input.title } : {}),
    description: input.description,
    openGraph: pageOpenGraph({
      title: ogTitle,
      description: ogDescription,
      url: input.path,
      image: input.ogImage,
    }),
    ...(input.includeCanonical !== false
      ? {
          alternates: {
            canonical: input.path,
          },
        }
      : {}),
    ...(input.robots !== undefined ? { robots: input.robots } : {}),
  };

  return metadata;
}

/** Builds the /api/og URL and alt metadata for a game route. */
export function buildGameOgImage(
  game:
    | "daily"
    | "speed_blitz"
    | "word_connections"
    | "matrix"
    | "sudoku"
    | "logic_grid"
    | "n_back"
    | "reverse_recall"
    | "roots",
  options?: { readonly alt?: string; readonly logicPuzzleId?: number },
): PageOgImageInput {
  const params = new URLSearchParams({ game });
  if (options?.logicPuzzleId !== undefined) {
    params.set("id", String(options.logicPuzzleId));
  }
  return {
    url: `/api/og?${params.toString()}`,
    width: 1200,
    height: 630,
    alt: options?.alt ?? OPEN_GRAPH_IMAGE_ALT,
  };
}
