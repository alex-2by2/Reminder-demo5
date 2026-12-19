# Easy Life Tools — repository map

This repository contains multiple isolated runtimes. Keep their dependencies, data ownership and deployment paths separate.

## Production consumer PWA

- Entry point: `index.html`
- Styles: `styles.css`
- Browser modules: `js/00-foundation/` through `js/09-new-features/`
- Identity and current user data: Firebase Authentication, Firestore and browser local storage
- PWA assets: `manifest.json`, `sw.js`, icons and legal HTML
- Build manifest: `FILES_IN_ORDER` in `build.js`
- Generated deployment output: `dist/` (never edit or commit generated output)

The root PWA remains the production consumer application until the React migration has complete feature and data parity and an explicitly approved cutover.

## Sole product API and Owner Console

- Source: `backend/`
- Entry: `backend/src/main.ts`; root module: `backend/src/app.module.ts`
- Runtime: Node.js `>=24.12.0 <25`, NestJS 11, TypeScript and MongoDB/Mongoose
- Includes the consumer API and Owner Console at `/owner/`
- Deployment: the single Render web service, root directory `backend`
- Generated output: `backend/dist/` (never frontend input)

Do not recreate a separate Express API or another Render backend.

## Firebase Cloud Functions

- Source and entry: `functions/index.js`
- Runtime: Node.js 22, Firebase Functions v2, Firebase Admin and Razorpay
- Dependencies and lockfile are owned by `functions/`
- Deploy independently through Firebase tooling
- Secrets belong in Firebase Secret Manager, never in browser code or Git

## Staged React consumer migration

- Source: `web/`
- Stack: React 19, TypeScript, Vite, Tailwind CSS v4, Radix primitives and Framer Motion
- Commands: `npm install --prefix web`, `npm run dev --prefix web`, `npm test --prefix web`, `npm run build --prefix web`
- Not the production entry point; preserve root PWA behavior until full migration and release gates pass

## Standalone glass dashboard

- Source: `dashboard/`
- Separate React/Vite UI foundation with illustrative sample financial data
- Not connected to live account, transaction or invoice records
- Not a replacement for the consumer app or Owner Console

## Tests and automation

- `tests/`: root PWA regression tests (Node test runner)
- `functions/*.test.js`: Cloud Function security/helper tests
- `security-tests/`: Firestore rules emulator tests
- `backend/**/*.spec.ts`: NestJS unit and integration tests
- `web/src/**/*.test.ts(x)`: React consumer app unit tests
- `.github/workflows/ci.yml`: repository-wide verification
- `.github/workflows/static.yml`: verifies and publishes the generated root PWA bundle to GitHub Pages

## Dependency ownership

Each runtime owns its own `package.json`, dependency tree and lockfile. Do not introduce a root workspace or combine lockfiles without a separately reviewed migration.

## Safe-change checklist

- [ ] Identify the owning runtime and read its `AGENTS.md`
- [ ] Preserve Firebase Auth, Firestore fields, localStorage keys and existing user data
- [ ] Keep root PWA script order aligned with `build.js`
- [ ] Keep source service-worker precache aligned with the root PWA modules
- [ ] Run focused tests, type checks and the owning runtime build
- [ ] Inspect CI and dependency/security audit results
- [ ] Do not deploy, migrate data, rotate secrets or change production configuration as part of ordinary cleanup
