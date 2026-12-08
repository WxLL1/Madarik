import {
  formatArabicCountParts,
  type ArabicCountForms,
  type ArabicCountUnit,
} from "@/lib/arabic-format";

/**
 * Renders a grammatically inflected Arabic count phrase (`تَمييز العدد`) with
 * any Western numeral isolated in `<bdi className="tabular-nums">`.
 */
export function ArabicCount({
  count,
  unit,
  oblique = false,
}: {
  readonly count: number;
  readonly unit: ArabicCountUnit | ArabicCountForms;
  readonly oblique?: boolean;
}) {
  const parts = formatArabicCountParts(count, unit, { oblique });

  if (parts.numberText === null) {
    return <>{parts.label}</>;
  }

  return (
    <>
      <bdi className="tabular-nums">{parts.numberText}</bdi> {parts.label}
    </>
  );
}
