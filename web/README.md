# Easy Life Tools — React consumer app

This is the staged React migration target for the Easy Life Tools consumer PWA.

## Stack

- React 19 + TypeScript
- Vite
- Tailwind CSS v4
- Radix primitives with shadcn/ui-style reusable components
- Framer Motion with reduced-motion support
- React Router

## Local development

```sh
npm install
npm run dev
npm run typecheck
npm run build
```

## Data compatibility

The first migration slice reads and writes the existing `reminders` and `habits` localStorage keys and keeps the current reminder fields. When the legacy runtime's `syncToCloud`, `toggleStatus`, `deleteReminder`, or `checkInHabit` functions are present on the same page, the UI delegates to them so their established Firebase sync, recurrence, recycle-bin and gamification behavior remains authoritative.

## Cutover policy

The root `index.html`, Firebase Authentication/Firestore runtime, service worker, Cloud Functions, NestJS API and Owner Console remain untouched by this initial migration. The React app is not the production entry point yet. Each existing feature must be ported and verified before the old runtime is retired or traffic is switched.
