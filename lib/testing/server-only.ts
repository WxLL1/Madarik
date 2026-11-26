/**
 * Test stub for the `server-only` package.
 *
 * The real package throws outside Next.js's `react-server` export condition,
 * which Vitest does not set. The guard only matters at build time, so tests
 * alias it to this empty module (see `vitest.config.mts`).
 */
export {};
