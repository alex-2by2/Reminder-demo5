# React consumer app boundary

- This folder is the staged React + TypeScript consumer application migration target.
- The production PWA at the repository root remains the current source of truth until feature parity, auth, cloud sync, offline, notification, payment and security verification are complete.
- Keep the existing localStorage keys and reminder/habit document shapes compatible. Do not create a second user-data store or silently migrate Firestore data.
- Do not delete or bypass legacy business logic where it handles recurring tasks, rewards, notifications, recycle-bin recovery, entitlement checks or cloud conflict resolution.
- Keep Owner Console and NestJS backend isolated; never import backend code into this browser app.
- Use the shared theme tokens and accessible Radix/shadcn-style primitives. Respect prefers-reduced-motion and mobile safe areas.
- Before any production cutover, prove route/feature parity and run root tests/build, backend checks, and this app's typecheck/build in CI.
