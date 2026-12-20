# Easy Life Tools

An all-in-one PWA for reminders/tasks, habits, calendar, Pomodoro, finance, khata, student mode, family sharing, and additional lifestyle features.

The browser PWA remains plain HTML/CSS/JavaScript and currently uses Firebase Authentication, Firestore, Firebase Cloud Functions, and Firebase Cloud Messaging.

## Running locally

Serve the project root with a static file server, for example:

```sh
npx serve .
```

`index.html` loads browser files from `js/` in the order listed in `build.js`'s `FILES_IN_ORDER`.

## Backend architecture

There is exactly **one backend runtime**: the NestJS + TypeScript application in `backend/`. It hosts both the consumer API and the Owner Console (`/owner/`) on the same Render service.

- Backend guide: `backend/README.md`
- Render deployment: single service, rootDir `backend`, health check `/health`
- Consumer API: Firebase ID-token authentication; MongoDB-backed profile/reminder endpoints
- Owner Console: separate Owner ID + password session; consumer Firebase login remains unchanged

The PWA continues to use its existing Firestore/local-storage path until a separately tested and reviewed migration. Consolidating backend runtimes does not migrate or alter user data.

## Tests

```sh
npm test
npm run typecheck:backend
npm run build:backend
npm run test:backend
```

GitHub Actions runs frontend regression tests, backend type-check/build/tests, JavaScript syntax checks, and the production PWA bundle build on pushes and pull requests. The repository-wide CI workflow also verifies the React apps, Firebase Functions, Firestore rules emulator suite, and dependency advisories.

## Production build

Run `node build.js` to generate the PWA bundle in `dist/`. Do not hand-edit generated output.

Set `EASY_LIFE_API_BASE_URL` to the exact HTTPS origin of the NestJS Render service when building. The GitHub Pages workflow also reads this from the `EASY_LIFE_API_BASE_URL` repository variable.

## Other deployment boundaries

- Firebase Cloud Functions: see `DEPLOY.md`.
- Firebase setup and feature prerequisites: see `SETUP-CHECKLIST.md`.
- Firestore security rules and indexes: `firestore.rules` and `firestore.indexes.json`.
- Firebase Hosting config: `firebase.json`.

## React consumer app migration

A React + TypeScript consumer app is being built in `web/` using Vite, Tailwind CSS v4, Radix/shadcn-style UI primitives and Framer Motion. It establishes the mobile-first glassmorphic Light/Dark design system and the first Home/Add/More/Settings UI slice.

```sh
npm install --prefix web
npm run dev --prefix web
npm run build --prefix web
```

**Migration safety:** the React app is not the production entry point yet. The existing root PWA remains active while Firebase Authentication/Firestore sync, offline/PWA behavior, notifications, billing, every secondary route and all feature workflows are migrated and verified. See [REACT-MIGRATION-PLAN.md](REACT-MIGRATION-PLAN.md) for the full feature inventory and commercial release gates. Do not remove the existing root app or switch production traffic before the release gate is complete.

## Standalone glass business dashboard

A separate React + TypeScript dashboard is available in `dashboard/`. It uses Vite, Tailwind CSS v4, shadcn/ui-compatible primitives, Lucide icons, and Recharts. It is intentionally isolated from the existing PWA and backend so the current Firebase data flows and production build remain unchanged.

```sh
npm install --prefix dashboard
npm run dev --prefix dashboard
npm run build --prefix dashboard
```

The dashboard currently displays illustrative sample financial data. It is a UI foundation, not yet connected to live account, transaction, or invoice records. Its production publishing route is intentionally not enabled.

## Project maintenance

- [Project structure](PROJECT-STRUCTURE.md) — runtime ownership and repository map.
- [Build guide](BUILD.md) — root PWA build and static deployment behavior.
- [Deployment boundaries](DEPLOY.md) — which runtime owns each deployment.
- [Cleanup and maintenance guide](CLEANUP-AND-MAINTENANCE.md) — safe dead-code removal, duplicate cleanup, verification, and documentation ownership.
- [Setup and release checklist](SETUP-CHECKLIST.md) — environment and production readiness checks.
