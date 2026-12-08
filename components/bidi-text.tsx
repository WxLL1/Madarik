import { Fragment } from "react";

import { splitArabicBidiTokens, type ArabicBidiToken } from "@/lib/arabic-format";

/**
 * Renders pre-split or inline-detected mixed Arabic/numeric/Latin text so
 * every embedded token stays safely isolated inside `<bdi>`.
 */
export function BidiText({
  text,
  segments,
}: {
  readonly text?: string;
  readonly segments?: readonly ArabicBidiToken[];
}) {
  const resolvedSegments =
    segments ?? (text !== undefined ? splitArabicBidiTokens(text) : []);

  return (
    <>
      {resolvedSegments.map((segment, index) =>
        segment.bidi ? (
          <bdi key={`${index}-${segment.text}`} className="tabular-nums">
            {segment.text}
          </bdi>
        ) : (
          <Fragment key={`${index}-${segment.text}`}>{segment.text}</Fragment>
        ),
      )}
    </>
  );
}
