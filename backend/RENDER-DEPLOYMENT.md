# NestJS API — Render deployment

The NestJS application in `backend/` is the repository's **only product API**. It serves authenticated consumer API routes and the Owner Console from the same Render web service. Do not create or retain a second Express/API service as part of this architecture.

## Render Blueprint

The repository-root `render.yaml` defines the service:

| Setting | Value |
| --- | --- |
| Service name | `reminder-demo5` |
| Root directory | `backend` |
| Runtime | Node.js |
| Build command | `npm install --include=dev && npm run build` |
| Start command | `npm run start:prod` |
| Health check | `/health` |
| Auto deploy | Enabled in the Blueprint |

The supported Node.js range is `>=24.12.0 <25.0.0`, as declared in `backend/package.json`. Keep the Render runtime compatible with that engine range.

## Environment variables

Configure values in the Render service environment. Never commit their values or put secrets in source code.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Set to `production` |
| `MONGODB_URI` | MongoDB connection string for a least-privilege database user |
| `FIREBASE_PROJECT_ID` | Existing Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | Firebase Admin service-account email |
| `FIREBASE_PRIVATE_KEY` | Matching Firebase Admin private key |
| `FRONTEND_ORIGINS` | Comma-separated exact browser origins allowed by CORS |
| `OWNER_LOGIN_ID` | Dedicated Owner Console login ID |
| `OWNER_PASSWORD` | Strong Owner Console password (at least 12 characters) |
| `OWNER_UIDS` | Optional comma-separated Firebase UIDs protected from dashboard disable actions |
| `OWNER_EMAILS` | Optional comma-separated verified emails protected from dashboard disable actions |
| `PORT` | Supplied by Render; the application also has a local fallback |

Owner Console login uses `OWNER_LOGIN_ID` and `OWNER_PASSWORD` and a server-side session. `OWNER_UIDS` and `OWNER_EMAILS` are protection allowlists for Firebase product-owner accounts; they do not authenticate the Owner Console. At least one protection allowlist must be configured before account-disable actions are enabled.

Do not paste credentials, service-account private keys, tokens, or database URIs into GitHub, source files, screenshots, or chat. Do not replace existing service values with blank Blueprint values.

## Proxy and rate limiting

The application derives the client key from a syntactically valid `CF-Connecting-IP` header and falls back to Express's request IP/socket address. It intentionally does not trust the full `X-Forwarded-For` chain. Do not add `trust proxy: true` or change this behavior without a separate security review and tests against the actual hosting request path.

Both the Owner login limiter and general API limiter currently use process-local memory. If the service is scaled to multiple instances, a shared rate-limit store will be required for consistent service-wide limits.

## Post-deployment verification

Use a dedicated test account and never use real customer data for destructive tests.

1. Confirm the Render deploy reports success and `/health` returns HTTP 200.
2. Check `/health/live` for process liveness and `/health/ready` for MongoDB readiness.
3. Call `GET /api/v1/me` with a valid Firebase ID token in a secure test client. Confirm the returned profile belongs to the verified token UID.
4. Test reminder create, list, read, update, soft-delete, and restore. Confirm a second Firebase account cannot read or change the first account's records.
5. Open `/owner/`; verify Owner ID login, session restore, logout, expiry, and rejection of invalid sessions.
6. Verify state-changing Owner Console requests reject missing or invalid same-origin/CSRF headers.
7. Inspect service logs for startup failures, database connection errors, unexpected restarts, and rate-limit behavior.

## Runtime and data boundaries

- Consumer Firebase Authentication and Owner Console session authentication remain separate.
- The root consumer PWA continues to use its existing Firestore/local-storage data path. The existence of MongoDB-backed API routes does not mean consumer data has been migrated.
- Firebase Cloud Functions remain an independently deployed runtime under `functions/`.
- Firestore rules and indexes are independently managed through `firebase.json`.
- The Owner Console static client lives in `backend/public/owner/` and is served by this NestJS process at `/owner/`.
- Do not change production environment values, migrate customer data, deploy another runtime, or cut over consumer persistence as part of routine code/documentation cleanup. Follow a separately reviewed release plan and obtain explicit approval for production changes.
