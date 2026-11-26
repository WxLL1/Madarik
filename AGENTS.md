# AGENTS.md — Madarik (مدارك)

Instructions for AI coding agents working in the Madarik repository.

## 1. Project Overview

Madarik (مدارك) is a free, Arabic-only mental challenge platform focused on short daily games.

**Product principles:**
- Arabic-first, Modern Standard Arabic, RTL everywhere.
- Mobile-first, fast, accessible, and lightweight.
- Instant play without registration.
- Entertainment only, not a medical or therapeutic product.
- Daily engagement through shared puzzles, streaks, and social sharing.

**Source of truth:** The PRD defines all product requirements, game mechanics, business rules, and scope. If this file conflicts with the PRD, the PRD wins. Never invent product behavior to resolve ambiguity.

## 2. Development Rules

Before making changes:

1. Read this file and the PRD completely.
2. Inspect the existing project structure and dependencies.
3. Understand existing implementations before modifying them.
4. Reuse existing components, utilities, and patterns.
5. Avoid unnecessary dependencies, abstractions, and refactoring.
6. Do not implement features outside the current phase without explicit approval.

**General rules:**
- Write clean, maintainable, strongly typed TypeScript.
- Prefer small, reusable components and pure functions.
- Keep game logic independent of UI components.
- Avoid `any`, duplicated logic, and unnecessary client-side state.
- Validate all external data and persisted state with Zod.
- Handle loading, error, empty, and unexpected states.
- Never use mock data as a replacement for real functionality.
- Do not leave unfinished features, placeholder implementations, or dead code.

## 3. Technology Stack

Use the following technologies:

| Area | Technology |
|---|---|
| Framework | Next.js (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| UI Components | shadcn/ui + Radix UI |
| Icons | Lucide |
| Animations | Motion |
| Game Effects | canvas-confetti |
| Global State | Zustand + Persist |
| Server Data | TanStack Query |
| Validation | Zod |
| Backend / Database | Supabase + PostgreSQL |
| Testing | Vitest |
| Hosting | Vercel |

Do not introduce alternative libraries for functionality already covered by this stack without a clear technical justification.

## 4. MVP Scope

Implement only the following features:

1. Home page.
2. Daily Word Connections puzzle.
3. Visual Matrix Memory practice game.
4. Emoji-based result sharing.
5. Local streak tracking.
6. About page and required disclaimer.
7. Anonymous analytics.

**Explicitly excluded from MVP:**
- User accounts and authentication.
- Leaderboards and competitive rankings.
- Badges and achievement systems.
- Hints and in-game currencies.
- Cognitive Radar.
- Ads, subscriptions, and payments.
- English UI or dialect support.
- Native mobile applications.

Do not prematurely implement Phase 2, 3, or 4 functionality.

## 5. Game Logic Requirements

Game logic must be implemented as pure, independently testable functions inside `lib/game/`.

### Daily Word Connections

- Exactly 16 unique words divided into 4 groups of 4.
- Difficulty levels range from 1 to 4.
- Maximum 4 mistakes.
- Selecting more than 4 tiles is prohibited.
- Detect the one-away condition when exactly 3 selected tiles belong to the same group.
- Correct submissions reveal and remove the corresponding group.
- Failed games reveal all solutions.
- Persist in-progress games locally.
- Allow only one daily attempt.
- All users receive the same daily puzzle.
- Daily rollover follows `Asia/Riyadh` timezone.
- Puzzle numbering starts from the configured launch date.

Never calculate the daily puzzle date using the visitor's local timezone.

### Visual Matrix Memory

- Start with a 3×3 grid and 3 illuminated tiles.
- Display the pattern for 2 seconds.
- Increase difficulty progressively.
- Support 3 lives.
- Wrong answers reduce lives and generate a new pattern for the repeated level.
- Store the best achieved level locally.

Patterns must be generated client-side.

### Important

Never put game rules directly inside React components. Components should handle presentation and user interaction; game functions should handle calculations, validation, progression, and scoring.

## 6. State Management & Persistence

Use Zustand with the persist middleware.

Storage key:

`madarik:v1`

Persist:
- Anonymous UUID.
- Current and best streak.
- Last completed puzzle date.
- Daily puzzle progress and results.
- Matrix Memory best level and play count.

Requirements:
- Validate persisted state with Zod when loading.
- Recover gracefully from corrupted or incompatible data.
- Never crash the application because of invalid localStorage.
- Keep the schema versioned.
- Avoid unnecessary localStorage writes.
- Do not store sensitive personal information.

Use TanStack Query for server-side data fetching, particularly `GET /api/daily`.

## 7. Backend & Security

Use Next.js Route Handlers as the server-side boundary between the frontend and Supabase.

**Database access:**
- Supabase server-side client only.
- Never expose the service-role key to the browser.
- Never access private database tables directly from client components.
- Validate API inputs and outputs using Zod.

**API requirements:**

`GET /api/daily`
- Return today's puzzle only.
- Never expose future puzzles.
- Respect the Riyadh daily boundary.
- Cache until the next Riyadh midnight.

`POST /api/events`
- Validate incoming events.
- Apply IP-based rate limiting.
- Insert events through the server-side service-role client.
- Reject unexpected event types and malformed properties.

**Supabase security:**
- No public SELECT access to puzzles.
- No public access to analytics events.
- Analytics insertion only through the server API.
- Apply appropriate RLS policies.

Treat all client-provided data as untrusted.

## 8. Puzzle Content & Validation

Daily puzzles must be generated offline and reviewed before publication.

Requirements:
- Validate puzzle structure using Zod.
- Exactly 4 groups with 4 unique words each.
- No duplicate words after Arabic normalization.
- No word can belong to multiple groups.
- Only `approved` puzzles can be published.
- Never publish unreviewed content.

Arabic normalization must support:
- Removing tashkeel.
- Normalizing أ، إ، آ to ا.
- Normalizing ى to ي.
- Normalizing ة to ه.

Human review must verify linguistic correctness, unambiguous grouping, difficulty progression, and cultural appropriateness.

Do not generate production puzzles dynamically during gameplay.

## 9. Arabic, RTL & UI Standards

This is a strictly Arabic-only application. `<html lang="ar" dir="rtl">` in every page.

The binding UI rules live in `.opencode/skills/arabic-rtl/SKILL.md` (load it for any
UI, style, or Arabic-copy change) and in `docs/PRD.md` §2, §9, §10.

Where they disagree, the PRD wins. Never ship English UI strings or dialect.


<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
