# Root PWA build and deployment

The production consumer PWA is the plain HTML/CSS/JavaScript application at the repository root. Its browser modules are loaded directly during development and bundled for static deployment.

## Build

Run from the repository root:

```sh
npm ci
npm run build
# equivalent:
node build.js
```

The dependency-free build script:

1. Checks that `index.html`, `FILES_IN_ORDER` in `build.js`, and the source service-worker precache agree.
2. Concatenates the JavaScript modules in their required execution order into `dist/app.bundle.js`.
3. Runs Node's syntax checker against the generated bundle.
4. Creates `dist/index.html` with one local bundle script.
5. Copies required styles, manifest, legal pages and icons.
6. Creates a deployment-specific `dist/sw.js` whose precache contains only files actually generated in `dist/`, then syntax-checks it and verifies every precache path exists.
7. Derives the deployed service-worker cache version from a SHA-256 hash of every precached app-shell asset, so changed JS, CSS, HTML, manifest, icons or legal pages invalidate stale offline caches automatically.

The script concatenates; it does not minify. Do not hand-edit `dist/`. Fix source files and rebuild.

## API origin

When the root PWA should call the NestJS API, set `EASY_LIFE_API_BASE_URL` to the exact HTTPS origin (no path, query or credentials) before building:

```sh
EASY_LIFE_API_BASE_URL=https://your-api.example node build.js
```

The GitHub Pages workflow reads the repository variable with this name. An empty value leaves the source HTML's configured default unchanged.

## Deployment paths

- **GitHub Pages:** push to `main`; `.github/workflows/static.yml` runs verification, builds `dist/`, uploads the Pages artifact and deploys it.
- **Firebase Hosting:** run `firebase deploy --only hosting` from the repository root after building. The root `firebase.json` points Hosting at `dist/`; do not run the command from inside `dist/`.

A successful local build is not proof that production deployment, Firebase configuration, API connectivity, push delivery or offline behavior is working. Check the relevant workflow and runtime after release.

## Safety

- Never publish `backend/`, `functions/`, `tests/`, `security-tests/`, `web/`, `dashboard/` or `node_modules/` as root PWA source.
- Do not remove the legacy PWA, service worker or Firestore/local-storage path while the React migration is incomplete.
- Do not deploy Firestore rules or Cloud Functions as a side effect of a frontend build.
