# AGENTS.md

Frontend-only prototype: Angular 21 (standalone, signals) + Taiga UI 5 + Mapbox GL v3 + Open-Meteo. All API calls go straight from the browser; no backend.

## Commands

- `npm start` — dev server (`ng serve`, port 4200; README recommends `--port 4300`)
- `npm run build` — production build. Deploy builds with `--base-href /RouteCast/` (required for GitHub Pages).
- `npm test` — unit tests (Vitest via `@angular/build:unit-test`); add `-- --watch=false` for a single run, as CI does. Specs sit next to the code as `*.spec.ts`. There is no linter; also check work with `npm run build`.
- Formatting: Prettier (`.prettierrc`: printWidth 100, single quotes; HTML uses the `angular` parser). No script wired — run `npx prettier --write <file>`.

## Architecture

- Entrypoint: `src/main.ts` → standalone `App` (`src/app/app.ts`). Router (`app.routes.ts`) is intentionally empty (single-page).
- `src/app/services/map.service.ts` — Mapbox: Search Box suggest/retrieve (debounced 350ms; suggestions have no coordinates until `locate()`), directions (alternatives=true, up to 3 routes), route rendering, labels, hover tooltips.
- `src/app/services/weather.service.ts` — Open-Meteo, one call per route (comma-separated coordinates), each point matched to the nearest hour of its ETA.
- Naming convention differs from Angular defaults: components are `app.ts` / `search-panel.ts` (no `.component.ts` suffix), services `*.service.ts`.
- `models/rain-scale.ts` defines the rain colour bands used by the map, route cards and legend. The README table repeats them — keep it in sync.
- `utils/route-timeline.ts` cuts routes into equal-time slices; weather sampling and line colouring both use it.
- `utils/road-condition.ts` estimates ice and lying snow from forecast data, and ranks trips (`tripLevel`). Word warnings as possibilities and never call a road safe.

## Gotchas

- `src/environments/environment.ts` has the only env config (no prod variant). The committed Mapbox token is public by design and restricted in Mapbox to `https://sarathcvjn.github.io`. For local work, save a separate localhost-restricted token in the browser (`localStorage.setItem('mapboxToken', …)`, read by `utils/mapbox-token.ts`); never commit it. Search and directions fail with 403 from origins a token does not allow, including other dev ports. Never commit secret (`sk.`) tokens or unused keys.
- tsconfig is strict (`noPropertyAccessFromIndexSignature`, `noImplicitOverride`, `strictTemplates`). Use bracket access for index-signature types and `override` on class member overrides.
- Taiga UI is set up with `provideTaiga` (dark mode) in `app.config.ts`; `angular.json` adds its theme CSS and copies its icons to `assets/taiga-ui/icons`. Style with `--tui-*` variables.
- CI (`.github/workflows/deploy-pages.yml`, Node 20, `npm ci`): deploys to GitHub Pages on push to `main`; uploads `dist/routecast/browser`. Production budget: initial bundle maxError 3MB — keep bundle size in mind.
- NPM only (`packageManager: npm@11.4.2`, `angular.json` cli packageManager). Don't switch to pnpm/yarn.
