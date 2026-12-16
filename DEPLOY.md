# Deployment boundaries

## PWA

Build the browser PWA from the repository root:

```sh
npm run build
```

Deploy `dist/` only through the configured GitHub Pages or Firebase Hosting
pipeline. Do not copy backend, functions, tests, or node_modules into it.

## Firebase Cloud Functions

The deployable Functions runtime is isolated in `functions/`.

```sh
npm install --prefix functions
firebase functions:secrets:set GEMINI_API_KEY
firebase functions:secrets:set RAZORPAY_KEY_ID
firebase functions:secrets:set RAZORPAY_KEY_SECRET
firebase deploy --only functions
```

Callable functions authenticate Firebase users. Server-side secrets must remain
in Firebase Secret Manager; only public identifiers are returned to clients.

## Firestore

Firebase Security Rules are independently reviewed and deployed:

```sh
firebase deploy --only firestore:rules
```

Do not deploy or edit rules as part of an unrelated PWA or Functions change.

## NestJS API

The sole product API is deployed from `backend/` as one web service.
Review [backend/README.md](backend/README.md) and
[render.yaml](render.yaml) before changing or deploying it.
