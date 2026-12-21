# Environment and release readiness checklist

Use this as a verification checklist, not as an instruction to redeploy every service. Check the existing Firebase and Render configuration first; do not replace working values with blanks or create duplicate resources.

## Firebase Cloud Functions

- [ ] Confirm the Firebase project selected by the CLI is the intended project before any deployment.
- [ ] Confirm `functions/package.json` and `firebase.json` both select Node.js 22. Node.js 20 was decommissioned for Cloud Functions on 2026-10-30; see the [runtime support schedule](https://docs.cloud.google.com/functions/docs/runtime-support).
- [ ] Confirm required secrets exist in Firebase Secret Manager:
  - `GEMINI_API_KEY` for the Gemini proxy
  - `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` for payment order/signature verification
- [ ] Confirm the scheduled `sendDueReminderPushes` function is deployed and its logs show successful delivery attempts.
- [ ] Review Firebase billing, scheduled-function usage and Firestore read volume before enabling the scheduler for a larger user base.

## Web push

The public VAPID key is already configured in `js/09-new-features/11-web-push.js`. It is a browser-facing public key, not a server secret. Do not replace it unless the Firebase Cloud Messaging configuration is intentionally rotated.

- [ ] Confirm the Firebase Cloud Messaging Web Push certificate matches the configured public VAPID key.
- [ ] Test permission request, token registration, notification delivery with the app closed, notification tap/actions and token removal on a dedicated test account/device.
- [ ] Confirm `sw.js` is served with revalidation and the current service-worker version activates successfully.

## Payments

- [ ] Confirm Razorpay credentials are stored as Firebase secrets; never place the Key Secret in browser code or repository files.
- [ ] Confirm the public Key ID returned to the client is the intended account's key.
- [ ] Verify checkout and signature validation in Razorpay test mode before enabling live credentials.
- [ ] Verify that a payment cannot grant Pro access unless the server verifies the payment signature and authoritative payment state.
- [ ] Confirm pricing and entitlement rules in the current Functions source before communicating a price to customers.

The Razorpay SDK is already declared in `functions/package.json`; do not install a duplicate copy or edit the lockfile as a setup step.

## NestJS / Render

- [ ] Confirm the single Render service uses root directory `backend` and Node.js `>=24.12.0 <25`.
- [ ] Confirm `MONGODB_URI`, Firebase Admin credentials, `FRONTEND_ORIGINS`, `OWNER_LOGIN_ID` and `OWNER_PASSWORD` are configured in Render.
- [ ] Confirm Owner Console login, logout, session expiry and unauthorized access behavior.
- [ ] Confirm consumer API requests reject missing/invalid Firebase tokens and enforce per-user data isolation.
- [ ] Confirm `/health` is healthy and inspect logs for restarts or database connection failures.

## Firestore security and data compatibility

- [ ] Run the Firestore rules emulator suite before changing or deploying rules.
- [ ] Verify private user data is inaccessible across accounts.
- [ ] Verify shared task and grocery payloads are restricted to the documented fields, only verified recipients can read them, and recipients can only accept pending shares.
- [ ] Verify workspace/family-wallet membership boundaries and server-owned subscription fields cannot be escalated by clients.
- [ ] Preserve existing user documents, localStorage keys and the root PWA's current Firestore sync behavior.
- [ ] Back up and rehearse restore before any future data migration.

## React migration release gate

- [ ] Complete every route and feature parity item in `REACT-MIGRATION-PLAN.md`.
- [ ] Verify Firebase Auth lifecycle, full Firestore sync, offline recovery, reminders, recurring schedules, notifications, PWA install/update and billing.
- [ ] Complete mobile/tablet/desktop, accessibility, security and performance checks.
- [ ] Obtain explicit release approval before changing the production entry point or retiring the root PWA.

## Deployment rule

A passing build or CI run is not by itself permission to deploy Firebase Functions, Firestore rules, Render services or production traffic. Deploy each runtime only through its reviewed release process.


## Legal and product-scope release gates

- [ ] Resolve the minimum-age policy consistently in the Terms and Privacy Policy; confirm the applicable child-consent requirements for every target market.
- [ ] Replace the liability/limitation-of-liability placeholder with jurisdiction-reviewed language.
- [ ] Replace the Privacy Policy's material-change notification placeholder and verify every data-retention, backup, analytics, and third-party-processing statement against the live configuration.
- [ ] Have the Terms and Privacy Policy reviewed by qualified counsel before public release. Keep `CURRENT_TERMS_VERSION` and the React `TERMS_VERSION` synchronized whenever approved legal text materially changes.
- [ ] Complete and verify Owner activity-log coverage for all sensitive Owner actions, define and implement an approved retention policy, and complete end-to-end authorization tests. The current NestJS Owner Console has a persisted, owner-protected activity page for successful sign-in/sign-out events plus user-access change attempts and successful outcomes, with bounded cursor pagination.
- [ ] Implement and verify Owner announcement history and message-forwarding workflows, including persistent records, authorization boundaries, delivery/error status, and Telegram integration. These workflows are not implemented in the current NestJS backend; obtain the correct Telegram bot repository/source before integrating them.
- [ ] Do not promote the React dashboard preview as a live Owner Console: `dashboard/` is illustrative and not connected to production business records.
