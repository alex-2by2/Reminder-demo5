# Project cleanup and maintenance guide

This guide defines a safe, repeatable cleanup process for Easy Life Tools. Cleanup must reduce maintenance cost without changing customer-visible behavior, data ownership, authentication, billing, security boundaries, or deployment behavior.

## Runtime ownership

| Runtime | Source of truth | Verification |
| --- | --- | --- |
| Production consumer PWA | Root `index.html`, `styles.css`, `js/`, `sw.js` | Root tests and `npm run build` |
| NestJS API and Owner Console | `backend/` | Backend typecheck, tests and build |
| Firebase Cloud Functions | `functions/` | Node.js 22 syntax/security tests and CI |
| Staged React consumer migration | `web/` | React tests, typecheck and build |
| Standalone illustrative dashboard | `dashboard/` | Typecheck and build |
| Firestore rules tests | `security-tests/` | Firebase emulator suite in CI |

Each runtime owns its own manifest, lockfile, configuration, and deployment boundary. Do not combine package manifests or lockfiles as a cleanup shortcut.

## What may be removed

A file, function, import, dependency, selector, or configuration entry may be removed only after checking all relevant references and runtime behavior.

Before deleting code, verify:

1. It is not loaded dynamically, referenced by string, used by an inline event handler, or called through a global browser function.
2. It is not referenced by HTML, CSS, a route registry, a feature catalogue, a build manifest, service-worker precache, Firebase/Render configuration, tests, scripts, or documentation.
3. It is not a compatibility adapter for existing localStorage keys, Firestore document fields, recurring reminders, notifications, billing, recovery, or cloud conflict resolution.
4. It is not a deployable entry point, security control, migration gate, legal page, or operational runbook.
5. The owning runtime's tests, typecheck, and build pass after the change.

An absence of ordinary text search results is not sufficient proof that browser-global or dynamically invoked code is unused.

## Safe cleanup workflow

1. Work on a dedicated branch; do not edit production `main` directly.
2. Read the repository and runtime-specific `AGENTS.md` instructions.
3. Establish a baseline by running the owning runtime's existing tests and builds.
4. Make small, reviewable changes grouped by concern: dead code, duplicate logic, imports/dependencies, CSS, naming/structure, and documentation.
5. Update all references together when moving or renaming files. For root PWA modules, keep `index.html`, `build.js`'s `FILES_IN_ORDER`, and `sw.js` precache synchronized.
6. Keep tests that protect security, data compatibility, payment verification, PWA behavior, and regressions. Remove a test only when its behavior is demonstrably obsolete and equivalent coverage remains.
7. Run focused checks after each group, then run the full CI-equivalent suite.
8. Inspect the final diff for accidental data-contract, security, dependency, deployment, or generated-file changes.
9. Open a pull request with a clear summary, tests, risks, and any intentionally deferred findings. Do not merge solely because a local build passes.

## Verification commands

Run only in the relevant runtime directory or from the repository root as shown:

```sh
# Root PWA regression suite and production bundle
npm test
npm run build

# NestJS API
npm run typecheck:backend
npm run test:backend
npm run build:backend

# React consumer migration
npm test --prefix web
npm run typecheck --prefix web
npm run build --prefix web

# Standalone dashboard
npm run build --prefix dashboard
```

Firebase Cloud Functions and Firestore rules are verified by the repository CI workflows. Do not deploy either as a side effect of cleanup.

## Files that are not ordinary cleanup targets

- `dist/`, `backend/dist/`, and `node_modules/`: generated/runtime output; do not hand-edit or commit.
- Package lockfiles: preserve and update only with the owning package manager when dependency changes are intentional.
- `firestore.rules`, `firestore.indexes.json`, Firebase configuration, Render configuration, and GitHub workflows: operational/security surfaces; change only with focused verification.
- `index.html`, `js/`, localStorage keys, Firestore field names, service-worker cache behavior, payment and entitlement logic: production compatibility surfaces.
- Legal pages, security policy files, tests, migration plans, and deployment runbooks: retain unless a replacement is complete and all references are updated.

## Documentation ownership

- `README.md`: project overview and entry-point links.
- `PROJECT-STRUCTURE.md`: runtime boundaries and repository map.
- `BUILD.md`: root PWA build and static deployment behavior.
- `DEPLOY.md`: deployment boundaries across runtimes.
- `SETUP-CHECKLIST.md`: environment and release readiness checks.
- `REACT-MIGRATION-PLAN.md`: staged migration and production cutover gates.
- `backend/README.md` and `backend/RENDER-DEPLOYMENT.md`: NestJS API operation.
- `backend/UNIFIED-BACKEND-ROUTES.md`: current staged API route contract.

Keep these documents consistent. If a route, environment variable, runtime, or deployment behavior changes, update its owning guide in the same change.
