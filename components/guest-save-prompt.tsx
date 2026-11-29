/**
 * The save-relevant guest surface (PRD §5.6): every result screen and progress
 * stat shows the pinned sign-in prompt instead of a claim — nothing is saved
 * for a guest, so no number is fabricated for them.
 */
export function GuestSavePrompt() {
  return (
    <p className="text-sm leading-relaxed text-muted-foreground">
      سجّل الدخول لحفظ تقدّمك ونقاطك والمشاركة في لوحة الصدارة.
    </p>
  );
}
