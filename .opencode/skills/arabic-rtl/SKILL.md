---
name: Arabic & RTL
description: Mandatory rules for every Madarik UI, style, or Arabic-copy change. Covers RTL layout with Tailwind logical utilities, bidi and mixed content (RLM, bdi, dir=auto), Arabic typography (IBM Plex Sans Arabic, line-height >= 1.6, Western digits), Arabic normalization for puzzle validation, MSA-only copy with the forbidden-claims list, game-surface rules, and the mobile RTL QA gate. Load this before editing any page, component, style, or Arabic string.
---

# Arabic & RTL

`docs/PRD.md` §2, §9, §10 and `AGENTS.md` §9 are the source of truth. This skill
is the working checklist that turns them into decisions at the keyboard. If they
ever disagree, the PRD wins and this file must be corrected.

Scope: every file under `app/`, `components/`, `lib/`, and any string a user can
read.

## 1. Root contract

```tsx
// app/layout.tsx
<html lang="ar" dir="rtl">
```

```tsx
// shadcn/Radix primitives need the direction context
import { DirectionProvider } from "@radix-ui/react-direction";

<DirectionProvider dir="rtl">{children}</DirectionProvider>
```

- `dir` is set once on `<html>`. Do not repeat it on `<body>` or every wrapper.
- The only legitimate `dir="ltr"` is an isolated input whose content is Latin by
  nature (URL, hex color, code). Scope it to that element, never to a container
  that holds Arabic text.
- Locale is `ar`; game dates always use `Asia/Riyadh` — never the visitor's
  timezone. The profile timezone (PRD §5.6) is captured once and used only
  for display copy, never for game logic.

## 2. Tailwind: logical utilities only

| Never | Use |
| --- | --- |
| `ml-*` / `mr-*` | `ms-*` / `me-*` |
| `pl-*` / `pr-*` | `ps-*` / `pe-*` |
| `left-*` / `right-*` | `start-*` / `end-*` |
| `border-l-*` / `border-r-*` | `border-s-*` / `border-e-*` |
| `rounded-l-*` / `rounded-r-*` | `rounded-s-*` / `rounded-e-*` |
| `text-left` / `text-right` | `text-start` / `text-end` |
| `space-x-*` | `gap-*` |
| `divide-x-*` | explicit `border-s-*` on children |
| `float-left` / `float-right` | `float-start` / `float-end` |

- `space-x-*` and `divide-x-*` are physical and invert badly in RTL. Use `gap`
  or explicit borders.
- `origin-left`, `translate-x-*`, and `bg-gradient-to-r` have no logical form.
  Gate them with the `rtl:` variant or derive the sign in JS (see §3).
- Absolute positioning: `start-*` / `end-*` only.
- A physical utility is allowed only with a one-line comment explaining why.
- Logical utilities (`ms/me/ps/pe/start/end/border-s/rounded-s/text-start`)
  need Tailwind >= 3.3. Pin a version that has them in task 1.1.

## 3. Directional icons and motion

- Chevrons, arrows, back/next: `rtl:-scale-x-100`, or a single
  `<DirectionalIcon />` wrapper so the flip is not duplicated per call site.
- Motion offsets must derive from direction, never hardcoded:

```tsx
const sign = dir === "rtl" ? -1 : 1;
<motion.div animate={{ x: 24 * sign }} />
```

- Anything that reads as "progress" (sliders, steppers, carousels) reverses its
  visual axis in RTL. The underlying number never reverses.
- Toasts, dialogs, and dropdowns: use Radix alignment (`align="start"`,
  `side="right"` becomes logical via `DirectionProvider`) and verify placement
  by eye. Do not patch positions with `left`/`right`.
- `prefers-reduced-motion` is a hard requirement, not a nice-to-have.

## 4. Arabic typography

- Font: `next/font/google` IBM Plex Sans Arabic, `subsets: ["arabic"]`,
  `display: "swap"`, exposed as a CSS variable mapped to Tailwind `font-sans`.
  System Arabic fallback always present.
- Body `line-height` >= 1.6 (`leading-relaxed` at minimum). Arabic diacritics
  and ascenders clip below that. Headings >= 1.3.
- Never apply `tracking-*` / `letter-spacing` to Arabic: it breaks glyph
  joining and the word stops reading as a word.
- No `uppercase` (meaningless), no synthetic `italic`, no `font-weight < 400`
  for body copy at mobile sizes.
- Digits: Western `0–9` everywhere — timers (`m:ss`), puzzle number (`#N`),
  streak, mistakes. Never Arabic-Indic numerals.
- Do not justify Arabic text or fake kashida. `text-start` plus normal wrapping.

## 5. Bidi and mixed content

- Share text starts with RLM `\u200F` (PRD §5.3) so chat apps keep row order.
  Verified in WhatsApp, X, and Telegram before the task is done.
- Wrap any Latin token, URL, code, or bare number that sits inside an Arabic
  sentence in `<bdi>` (or `dir="auto"` on the element):

```tsx
<p>أفضل نتيجة: <bdi>{level}</bdi> — الوقت <bdi>{formatMs(timeMs)}</bdi></p>
```

- Punctuation directly after a number (`#12.`) is the classic breakage: keep
  the number in `<bdi>` and the punctuation outside it.
- Do not hand-insert RLM/LRM inside normal UI copy. It is only for the generated
  share string.

## 6. Arabic normalization (game logic only)

Lives in exactly one pure module, `lib/game/normalize.ts`, covered by tests in
task 2.2. Components never normalize; they display the original word.

The complete allowed transform list — nothing else:

1. Strip tashkeel (`U+064B`–`U+0652`, `U+0670`).
2. `أ` `إ` `آ` -> `ا`.
3. `ى` -> `ي`.
4. `ة` -> `ه`.
5. Trim surrounding whitespace.

Do not add tatweel stripping, `ي` -> `ى`, `ه` -> `ة`, or diacritic folding
beyond the list. Any extra transform silently changes which puzzles are valid,
which is a content decision, not an implementation detail. Ask first.

Normalized form is for comparison and duplicate detection only. Store and render
the original spelling from the puzzle payload.

## 7. Copy rules (PRD §2)

- Modern Standard Arabic only. No dialect words, no English UI strings.
- Forbidden, in any phrasing: treat/cure, improves memory, boosts
  concentration, ADHD, "scientifically proven" — and their Arabic equivalents
  (`علاج`, `شفاء`, `يحسّن الذاكرة`, `يزيد التركيز`, `مثبت علميًا`).
- Pinned platform description (PRD §2), verbatim, as the one shared constant
  used by the footer and About:

  «مدارك منصّة عربية مجانية للتحدّي الذهني اليومي القصير»

- Retired strings — never ship them anywhere again (PRD §2): the retired
  Phase 1 medical/therapeutic disclaimer (superseded by the pinned platform
  description above) and every «بلا تسجيل» claim (accounts exist; guests play
  without saving).
- Progress is only ever described as in-game performance: streak, XP, rank,
  best level, solve time, score, mistakes. Never as a benefit to the person.
- Arabic punctuation: `،` `؛` `؟` and « » for quotes. Do not ship `,` or `?`
  inside Arabic sentences.

## 8. Game surfaces

- Grid flow right-to-left is a rendering concern. Logic uses array indices only
  and never infers a group from a visual position.
- Tiles: >= 44px target, `aria-pressed`, keyboard operable, visible focus.
- Difficulty is never color-only: each level also carries a distinct icon or
  shape (PRD §5.1).
- Counters and timers: `<bdi>` plus `tabular-nums` so they do not jitter.
- The matrix grid is index-based; a wrong tap loses a life and repeats the same
  level with a new pattern.

## 9. QA gate

Run before marking any UI task done:

1. 320px and 360px, iOS Safari and Android Chrome, RTL — no horizontal overflow.
2. Grep the diff for physical utilities:

   ```bash
   rg -n '\b(ml|mr|pl|pr|left|right|border-l|border-r|rounded-l|rounded-r|text-left|text-right|space-x|divide-x)-' app components
   ```

3. Keyboard-only pass, then `prefers-reduced-motion` pass.
4. Arabic diacritics not clipped; body line-height >= 1.6.
5. Copy audit: no forbidden claim, pinned description byte-identical, no
   dialect, no retired strings (old disclaimer, «بلا تسجيل»).
6. Share string pasted into a real chat app once per release.

## 10. Red flags — stop and fix

- `dir="ltr"` on a wrapper that contains Arabic.
- `text-right` / `mr-` / `left-` anywhere in a diff.
- Arabic-Indic numerals, or a `toLocaleString` without a fixed locale.
- `tracking-wide` on Arabic text.
- A row of Arabic labels spaced with `space-x-*` instead of `gap-*`.
- A design skill loaded without `arabic-rtl` — this skill always applies on top.
