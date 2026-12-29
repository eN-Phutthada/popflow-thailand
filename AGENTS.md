<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## Data Governance & Privacy Rules

- **NEVER** read, list contents of, sample, or transmit raw data files under `data/` or any `*.csv` / `*.tsv` / `*.parquet` files or `.env*` secrets.
- **NEVER** query or print actual data rows or values from `mobility_db` tables (`population_migration`, `population_density_grid`, `population_density_grid_merged`, `od_trips`, etc.) into chat or logs. Only inspect schema definitions (`\d`) or aggregate `COUNT(*)` / `EXPLAIN` plans when strictly necessary.
- Use synthetic/mock data for tests and examples.

## Project Context & Verification

- **Stack:** Next.js 16.5 (`app/`), React 19, TypeScript (`strict`), Tailwind CSS 4, `shadcn/ui`, MapLibre GL JS v6, `pmtiles`, PostGIS 17-3.5 (`sql/mobility_schema.sql`), GeoServer (WMS `image/png` + WFS behind Nginx cache), and OSRM (`docker-compose.yml`).
- **Key boundaries:** Keep shared UI primitives in `components/ui/`, Desktop HUD (`app/components/DesktopHud.tsx`) separated from Mobile HUD (`app/components/mobile/*`), UI/map hooks in `app/hooks/`, pure utilities in `app/utils/`, and GeoServer proxy security/caching in `app/api/geo/[...path]/route.ts` + `app/utils/geoProxySecurity.ts`.
- **Verification (Tiered Gate):**
  - Core: `npx next typegen`, `npx tsc --noEmit`, `yarn lint`, `yarn test:unit`, `NODE_ENV=production yarn build`, and `yarn sync:sld` (after changing `FIXED_*_STOPS`).
  - E2E (`tests/e2e/` — 5 domain suites: `smoke.spec.ts`, `desktop-hud.spec.ts`, `mobile-hud.spec.ts`, `map-and-api.spec.ts`, `i18n-a11y.spec.ts`): run targeted spec(s) for fast iteration or full `yarn test:e2e`; verify port `3000` has no stale server after `yarn build`.
  - UI Audit: `yarn audit:ui` (e.g., `--only-responsive` or `--lang=both --all-viewports`) when editing UI, layout, or CSS.
- **Git & Hygiene Gate:** **Never** commit, push, merge, or create a git tag until the user reviews the diff and test results and explicitly approves. Never commit ignored/local files under `.agents/*`, `/temp/`, or `artifacts/`.
- **Workspace Skills (`.agents/skills/`, local-only):** Load on demand based on task scope:
  - `nextjs-react-ts-popflow` — Next.js 16, React 19, TypeScript strictness, `next/dynamic`, hooks/utils separation.
  - `maplibre-gis-performance` — MapLibre layers/sources, PMTiles, WMS/WFS, Time-Lapse sync, slider debounce, SLD sync.
  - `ui-responsive-i18n` — Desktop/Mobile HUD, Tailwind CSS, transitions/LayoutNG, WCAG 2.1 AA, TH/EN i18n, responsive audits.
  - `postgis-geoserver-osrm` — PostGIS SQL/indexes, materialized views, GeoServer SQL Views, Nginx cache, OSRM routing.
  - `security-api-hygiene` — `/api/geo` proxy allowlist, CQL/`viewparams` defense, `Cache-Control` SWR vs `no-store`, DTOs.
  - `code-review-debugging` — Memory-leak/cleanup audit, Chrome DevTools Console/Network inspection, pre-merge checks.
