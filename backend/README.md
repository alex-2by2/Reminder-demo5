# Easy Life Tools — NestJS API and Owner Console

This is the repository's sole product backend. One NestJS application hosts the consumer API and the Owner Console and is deployed as one Render web service.

## Runtime and commands

- Node.js: `>=24.12.0 <25.0.0` (see `engines` in this directory's `package.json`)
- NestJS 11 + TypeScript
- MongoDB Atlas through Mongoose
- Source entry: `src/main.ts`; root module: `src/app.module.ts`
- Owner Console static assets: `public/owner/`

Run from this directory:

```sh
npm install
npm run typecheck
npm run build
npm test
npm run start:dev
```

A valid `MONGODB_URI` is required to start the application. Firebase Admin credentials are required for protected routes that verify Firebase ID tokens.

## HTTP surfaces

- `GET /health`: backward-compatible MongoDB readiness check (outside the API prefix)
- `GET /health/live`: process liveness check that remains healthy during a database outage
- `GET /health/ready`: explicit dependency readiness check (MongoDB must be connected)
- `/api/v1`: consumer and owner-session API
- `/owner/`: Owner Console served by this same NestJS process
- `/__/auth`: same-origin Firebase Auth helper proxy.

Every API request receives a server-generated `x-request-id` response header. The ID is attached to the Express request as `requestId` for consistent correlation in future logs and diagnostics; client-supplied IDs are ignored. The NestJS application also enables graceful shutdown hooks so Render termination signals can close managed connections cleanly.

Consumer routes verify the Firebase ID token and derive user identity from that verified token. User-owned MongoDB reads and writes must remain scoped to the verified UID.

Reminder endpoints currently include create, paginated list, read, update, soft-delete and restore operations under `/api/v1/reminders`. Check the controllers and DTOs for the current exact contract before adding clients.

Owner-only endpoints are protected by the dedicated Owner ID session and include `GET /api/v1/admin/activity` for paginated owner sign-in/sign-out events, user-access change attempts, and successful user-access changes (bounded page size with an opaque cursor). Activity records are written server-side to the restricted Firestore `owner_activity` collection; client Firestore access remains denied.

The production PWA continues using its existing Firestore/local-storage path. The presence of this API does not mean that consumer records have been migrated to MongoDB.

## Render configuration

The repository Blueprint (`../render.yaml`) defines one free-plan web service with:

- Root directory: `backend`
- Build: `npm ci --include=dev && npm run build`
- Start: `npm run start:prod`
- Health check: `/health`

Render supplies `PORT`. Existing service environment values are managed in Render; do not overwrite them with blank Blueprint values.

## Environment variables

Configure values in the Render service environment, never in committed files:

- `MONGODB_URI`: least-privilege MongoDB connection string
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`: Firebase Admin credentials
- `FRONTEND_ORIGINS`: comma-separated exact allowed browser origins
- `OWNER_LOGIN_ID`, `OWNER_PASSWORD`: dedicated Owner Console credentials
- `OWNER_UIDS`, `OWNER_EMAILS`: configured owner allowlists for privileged operations
- `PORT`: supplied by Render

Never commit secrets, service-account files, tokens or production data.

## Security and compatibility boundaries

- Consumer Firebase authentication and Owner Console password/session authentication are separate.
- Owner session cookies are HttpOnly, Secure and SameSite=Strict; sessions expire after eight hours.
- Private API responses use `Cache-Control: no-store, private`; do not cache owner or account data in browsers or intermediaries.
- The Owner Console uses a strict self-only style policy; keep markup and dynamic styling free of inline style attributes and JavaScript style writes.
- Never trust client-supplied UID, role, owner status, payment status or subscription entitlement.
- Keep every user-owned database operation scoped to the verified UID.
- Preserve the existing Firestore/local-storage consumer data contract until a separately reviewed migration is approved.
- Do not change production configuration, migrate data or deploy from a documentation/code-cleanup branch.
