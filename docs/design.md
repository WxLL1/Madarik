# Madarik — Design Direction (M1 tokens)

This document records the aesthetic direction and the token conventions set in
M1 (`app/globals.css`). It is the reference for every surface built in M6–M10.
Where it conflicts with the PRD, the PRD wins.

## Concept — مدار اليوم

The name مدارك evokes **orbit** — a daily cycle. The identity is built around
the one thing players actually look at and share: the **four difficulty
colors**. They progress like a desert sunset, gold → jade → dusk blue → night
violet, matching the share emoji the PRD pins (🟨🟩🟦🟪).

Everything else recedes so this ramp carries all color meaning:

- **Moon-sand base:** a barely warm white surface (`oklch(0.985 0.004 90)`)
  with deep indigo ink (`oklch(0.27 0.02 265)`) — the night sky the moon
  orbits in, kept out of the way.
- **Brand accent:** deep indigo (`oklch(0.42 0.1 275)`), deliberately distinct
  from all four difficulty hues so game semantics stay unambiguous.
- Dark mode flips to the night sky: same hues, deeper surface, brighter ink.
  The dark token block is selected by `[data-scheme="dark"]` (Tailwind
  `dark:` via `@custom-variant dark (&:is([data-scheme="dark"] *))`) — not a
  `.dark` class. No toggle ships in the MVP; the tokens are ready if one is
  added later (wire `next-themes` with `attribute="data-scheme"`).

Never introduce a color that competes with the difficulty ramp for meaning.
Neutral surfaces stay sand/ink; meaning-bearing color is difficulty color;
actions are indigo.

## Difficulty ramp (PRD §5.1)

| Difficulty | Name (UI) | Token | Approx. | Icon / shape | Share emoji |
|---|---|---|---|---|---|
| 1 | سهل | `--d1` | gold `oklch(0.82 0.14 90)` | Sun (شمس) | 🟨 |
| 2 | متوسط | `--d2` | jade `oklch(0.5 0.11 155)` | Sprout (نبتة) | 🟩 |
| 3 | صعب | `--d3` | dusk blue `oklch(0.52 0.13 245)` | Waves (أمواج) | 🟦 |
| 4 | خبير | `--d4` | night violet `oklch(0.52 0.19 305)` | Moon (هلال) | 🟪 |

Token contract (mirrors the shadcn pattern):

- `--dN` — the strong color, used for revealed groups and solid fills.
- `--dN-foreground` — text **on** `--dN` (dark brown on gold; near-white on
  the three deep hues). Both pairs hold AA contrast in light and dark.
- `--dN-soft` — a tinted chip/legend background. **Text on soft tints is
  always the base ink** (`foreground`), never a per-difficulty text color.

Color is never the only difference (PRD §5.1): every difficulty also carries
its icon from the table above — a day-to-night arc that matches the hue story.
Icons are non-directional; no RTL mirroring needed. The Lucide icons for M6/M7:
`SunIcon`, `SproutIcon`, `WavesIcon`, `MoonIcon`.

## Type

- **IBM Plex Sans Arabic** via `next/font` (`subsets: ["arabic"]`,
  `display: "swap"`), weights 400/500/600/700. Fallback: `system-ui, Tahoma`.
- Body line-height **≥ 1.6** (`leading-relaxed` floor); headings ≥ 1.3
  (`leading-snug` floor). Diacritics clip below this.
- **Never** apply `tracking-*` (breaks glyph joining), `uppercase`
  (meaningless), or synthetic italic on Arabic.
- Digits: Western `0–9` everywhere (`#N`, timers `m:ss`, streak, mistakes).
  Counters also get `tabular-nums` + `<bdi>` so they do not jitter or flip.
- Roles: one family. 700 for hero/wordmark, 600 for section titles, 500 for
  interactive labels, 400 for body. Display and body are the same face — the
  type treatment comes from weight and size only.

## Radii and spacing

- `--radius: 0.75rem` (12px). Scale: `rounded-md` 9.6px (controls),
  `rounded-lg` 12px (tiles/cards), `rounded-xl` ~17px (sheets/toasts).
  Friendly board-game corners; never pill on game tiles.
- 4px spacing grid (Tailwind default). Game board: `gap-2` between tiles —
  4 columns fit 360px with ~76px tiles (≥ 44px target) and 320px with ~68px.
- Containers: page shell (home/header/footer) `max-w-5xl`; profile and wide
  logic grid `max-w-3xl`; game surfaces `max-w-md`; reading measure (About)
  `max-w-[32.5rem]` — the rendered width of 65ch at
  IBM Plex Sans Arabic, fixed in rem so the font swap cannot re-measure
  the column (a `ch` measure shifts with every font load). All with
  `px-4` gutters and safe-area padding (see shell).

## Logical-utility convention (binding)

The entire UI is RTL. Layout utilities must be direction-logical so nothing
has to be maintained twice.

| Never | Use |
|---|---|
| `ml-*` `mr-*` | `ms-*` `me-*` |
| `pl-*` `pr-*` | `ps-*` `pe-*` |
| `left-*` `right-*` (absolute) | `start-*` `end-*` |
| `border-l-*` `border-r-*` | `border-s-*` `border-e-*` |
| `rounded-l-*` `rounded-r-*` | `rounded-s-*` `rounded-e-*` |
| `text-left` `text-right` | `text-start` `text-end` |
| `space-x-*` / `divide-x-*` | `gap-*` / explicit `border-s-*` on children |

- `translate-x-*`, `origin-left/right`, and `bg-gradient-to-r` have no logical
  form: gate them with `rtl:` or derive the sign in JS
  (`const sign = dir === "rtl" ? -1 : 1`).
- A physical utility is allowed only with a one-line comment explaining why.
- Gate before marking any UI task done:

  ```powershell
  rg -n "\b(ml|mr|pl|pr|left|right|border-l|border-r|rounded-l|rounded-r|text-left|text-right|space-x|divide-x)-" app components
  ```

  (`left-`/`right-` matches inside comments are fine; code must be silent.)

## Motion principles

- Motion answers actions (submit, reveal, win), never decorates page load.
- Directional motion derives its sign from direction, never a hardcoded
  `translate-x`. A "next" slide enters from the start side.
- `prefers-reduced-motion` is a hard requirement: every animation has a
  non-animated fallback.
- Confetti: win only, reduced-motion aware (M6).

## Phase 2 surfaces (P1–P8)

New surfaces follow the locked system — no new theme, no competing colors:

- **Auth pages (/signin, /signup) and profile:** reading-page calm; indigo
  actions; inputs rely on the shadcn input/button states with visible focus.
- **Game cards (home):** moon-sand cards, indigo chevron, ≥ 44px full-card
  links. The Weekend Speed Blitz card is the one accent-forward card
  (indigo border/headline) because it is an event, not a plain game mode.
- **Leaderboards:** neutral rows; rank distinction comes from ink weight and
  position, never from medal colors that compete with the difficulty ramp;
  the signed-in player's own row gets the indigo soft tint.
- **Per-game boards (sudoku, logic grid, n-back, reverse recall, blitz):**
  boards stay index-based; the matrix precedent (indigo attention accent for
  the active pattern; difficulty colors never borrowed) extends to every new
  board. Blitz uses indigo for the timer and combo meter.
- **Achievements:** locked = dimmed ink + lock shape; unlocked = indigo soft
  tint + check shape — shape plus luminance, never hue-only.
- **Fixed vs editable cells (sudoku):** weight/background distinction, not
  hue — the PRD §5.12 rule that color is never the only difference.
