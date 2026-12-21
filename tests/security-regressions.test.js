"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

test("web push no longer compares the configured VAPID key to itself", () => {
  const source = read("js/09-new-features/11-web-push.js");
  assert.match(source, /FCM_VAPID_KEY === 'PASTE_YOUR_WEB_PUSH_VAPID_KEY_HERE'/);
  assert.doesNotMatch(source, /FCM_VAPID_KEY === 'BFG9RxWVk2iaPw2eD6zOkGf2MwvBrMDT2SP7FMKpxo3lxHBIXHY9efXGTdd83i8E8o7UUwSaIupxVepny6scSEI'/);
});

test("Razorpay checkout uses the server-returned public key ID", () => {
  const client = read("js/09-new-features/13-payments.js");
  const functions = read("functions/index.js");
  assert.match(client, /const \{ orderId, amount, currency, keyId \} = result\.data/);
  assert.match(client, /key: keyId/);
  assert.doesNotMatch(client, /PASTE_YOUR_RAZORPAY_KEY_ID_HERE/);
  assert.match(functions, /order\.notes\.uid !== request\.auth\.uid/);
  assert.match(functions, /payment\.status !== "captured"/);
  assert.match(functions, /collection\("processed_payments"\)/);
});

test("client Firestore rules cannot change server-owned Pro entitlements", () => {
  const rules = read("firestore.rules");
  assert.match(rules, /allow create:[\s\S]*?hasAny\(\['isProUser', 'proExpiresAt', 'referredBy', 'referralCount'\]\)/);
  assert.match(rules, /allow update:[\s\S]*?affectedKeys\(\)[\s\S]*?hasAny\(\['isProUser', 'proExpiresAt', 'referredBy', 'referralCount'\]\)/);
  const sync = read("js/01-core/03-sync-profile.js");
  assert.doesNotMatch(sync, /^\s*isProUser:\s*isProUser,/m);
});

test("legacy client-only Pro activation shortcut is absent", () => {
  assert.doesNotMatch(read("js/01-core/02-navigation-auth.js"), /function activatePro\s*\(/);
});

test("Terms gate does not silently fail open on read errors", () => {
  const source = read("js/09-new-features/10-tos-gate.js");
  assert.match(source, /catch \(e\) \{[\s\S]*?openModal\('tosGateModal'\)/);
  assert.doesNotMatch(source, /fail open rather than locking someone out/);
});

test("scheduled pushes interpret local reminder times and use per-device delivery leases", () => {
  const functions = read("functions/index.js");
  const reminders = read("js/02-tasks/03-reminders-core.js");
  assert.match(functions, /function parseReminderTimestamp\(value, timeZone\)/);
  assert.match(functions, /parseReminderTimestamp\(reminder\.time, reminder\.timeZone\)/);
  assert.match(functions, /const windowStart = now - 10 \* 60 \* 1000/);
  assert.match(functions, /scheduledAt < windowStart \\|\\| scheduledAt > windowEnd/);
  assert.match(functions, /db\.runTransaction\(async \(tx\) =>/);
  assert.match(functions, /collection\("push_deliveries"\)/);
  assert.match(functions, /messaging\.send\(/);
  assert.doesNotMatch(functions, /sendEachForMulticast/);
  assert.doesNotMatch(functions, /successCount > 0/);
  assert.match(reminders, /timeZone: Intl\.DateTimeFormat\(\)\.resolvedOptions\(\)\.timeZone/);
  assert.match(reminders, /pushSent: false/);
  assert.ok(functions.includes(String.raw`/(?:Z|[+-]\d{2}:?\d{2})$/i`), "offset timestamps must match the timezone suffix pattern");
  assert.ok(functions.includes(String.raw`/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/`), "datetime-local values must match the local timestamp pattern");
});

test("per-device push delivery claims are deterministic and lease-aware", () => {
  const {
    CLAIM_LEASE_MS, deliveryDocumentId, canClaimDelivery, buildReminderPush
  } = require("../functions/push-delivery");
  const id = deliveryDocumentId("r1", 12345, "token-a");
  assert.match(id, /^[a-f0-9]{64}$/);
  assert.equal(deliveryDocumentId("r1", 12345, "token-a"), id);
  assert.notEqual(deliveryDocumentId("r1", 12345, "token-b"), id);
  assert.notEqual(deliveryDocumentId("r1", 12346, "token-a"), id);
  assert.equal(CLAIM_LEASE_MS, 5 * 60 * 1000);
  assert.equal(canClaimDelivery(null, 100), true);
  assert.equal(canClaimDelivery({ status: "sent" }, 100), false);
  assert.equal(canClaimDelivery({ status: "sending", leaseUntil: 200 }, 100), false);
  assert.equal(canClaimDelivery({ status: "sending", leaseUntil: 99 }, 100), true);
  const payload = buildReminderPush({ id: 7, task: "Test", notes: "<b>Hello</b>" });
  assert.equal(payload.notification.body, "Hello");
  assert.equal(payload.data.reminderId, "7");
  assert.equal(buildReminderPush({ id: 8, notes: "x".repeat(200) }).notification.body.length, 150);
});

test("referral application validates input, rechecks atomically, and preserves pending state on failure", () => {
  const functions = read("functions/index.js");
  const client = read("js/09-new-features/16-referral.js");
  assert.match(functions, /typeof request\.data\?\.referralCode !== "string"/);
  assert.match(functions, /referralCode\.length > 32/);
  assert.match(functions, /where\("uniqueId", "==", referralCode\)\.limit\(2\)/);
  assert.match(functions, /matches\.size > 1/);
  assert.match(functions, /await db\.runTransaction[\s\S]*newUserDoc\.data\(\)\.referredBy/);
  assert.match(client, /sessionStorage\.removeItem\('pendingReferralCode'\)/);
  assert.match(client, /e\.code === 'already-exists'/);
});

test("Razorpay receipts are bounded and the owner console permits local loopback HTTP", () => {
  const functions = read("functions/index.js");
  const ownerApp = read("backend/public/owner/app.js");
  assert.match(functions, /receipt: "pro_" \+ receiptSuffix/);
  assert.doesNotMatch(functions, /receipt: "pro_" \+ request\.auth\.uid/);
  assert.match(ownerApp, /url\.protocol === 'http:' && isLoopback/);
});

test("mobile styles keep checkbox controls compact and the fixed navigation correctly positioned", () => {
  const styles = read("styles.css");
  assert.match(styles, /input\[type="checkbox"\], input\[type="radio"\][\s\S]*width: auto/);
  assert.match(styles, /@media \(max-width: 600px\)[\s\S]*\.bottom-nav[\s\S]*left: 12px[\s\S]*transform: none/);
  assert.match(styles, /@media \(max-width: 600px\)[\s\S]*#authScreen[\s\S]*width: calc\(100% - 32px\)/);
  assert.match(styles, /body\.dark-mode #splashScreen[\s\S]*background: #000000/);
});

test("deep mobile style pass removes excess width constraints and reserves banner space dynamically", () => {
  const styles = read("styles.css");
  const settings = read("js/06-lifestyle/02-settings-core.js");
  const html = read("index.html");
  assert.match(styles, /\*, \*::before, \*::after \{ box-sizing: border-box; \}/);
  assert.doesNotMatch(styles, /body \{ min-width: 320px; \}/);
  assert.match(styles, /@media \(max-width: 340px\)[\s\S]*grid-template-columns: 1fr/);
  assert.match(styles, /body\.pwa-banner-visible[\s\S]*196px/);
  assert.match(settings, /document\.body\.classList\.add\('pwa-banner-visible'\)/);
  assert.match(settings, /document\.body\.classList\.remove\('pwa-banner-visible'\)/);
  assert.match(html, /onclick="dismissPWABanner\(\)"/);
});

test("latest Liquid Glass refresh provides refractive surfaces and mobile sheet styling", () => {
  const styles = read("styles.css");
  assert.match(styles, /iOS LIQUID GLASS 26/);
  assert.match(styles, /--liquid-blur:\s*blur\(32px\)\s*saturate\(190%\)/);
  assert.match(styles, /\.bottom-nav[\s\S]*var\(--liquid-surface-strong\)/);
  assert.match(styles, /\.modal-content[\s\S]*var\(--liquid-surface-strong\)/);
  assert.match(styles, /@media \(max-width: 600px\)[\s\S]*border-radius: 30px 30px 0 0/);
});

test("dashboard polish improves header, cards, tabs, and auth presentation", () => {
  const styles = read("styles.css");
  assert.match(styles, /#page-home \.header-actions[\s\S]*justify-content: space-between/);
  assert.match(styles, /#page-home \.widget-card[\s\S]*min-height: 118px/);
  assert.match(styles, /\.tab-bar,[\s\S]*\.shift-view-toggle[\s\S]*backdrop-filter/);
  assert.match(styles, /#authScreen[\s\S]*border-radius: 30px/);
});

test("frontend-wide Liquid Glass pass covers cards, settings, controls, and banners", () => {
  const styles = read("styles.css");
  assert.match(styles, /Frontend-wide Liquid Glass surface pass/);
  assert.match(styles, /\.settings-card,[\s\S]*\.widget-toggle-row,/);
  assert.match(styles, /\.finance-tab,[\s\S]*\.templates-list[\s\S]*backdrop-filter/);
  assert.match(styles, /\.cookie-banner,[\s\S]*\.offline-banner/);
});

test("deep style review preserves modal scrolling and limits media overflow", () => {
  const styles = read("styles.css");
  assert.match(styles, /\.modal-content \{[\s\S]*overflow-y: auto[\s\S]*-webkit-overflow-scrolling: touch/);
  assert.doesNotMatch(styles, /\.modal-content\s*\{\s*overflow:\s*hidden\s*;/);
  assert.match(styles, /img, canvas, video, svg[\s\S]*max-width: 100%/);
  assert.match(styles, /pre, code[\s\S]*overflow-wrap: anywhere/);
});

test("code and documentation cleanup removed stale ad-hoc app logging and build guidance", () => {
  const bootstrap = read("js/01-core/01-bootstrap.js");
  const alarm = read("js/02-tasks/03-reminders-core.js");
  const family = read("js/08-khata-family/03-family-profile.js");
  const buildGuide = read("BUILD.md");
  const deployGuide = read("DEPLOY.md");
  assert.doesNotMatch(bootstrap, /console\.(log|warn|error)\(/);
  assert.doesNotMatch(alarm, /console\.log\(/);
  assert.doesNotMatch(family, /console\.log\(/);
  assert.doesNotMatch(buildGuide, /This app has no build step today/);
  assert.match(deployGuide, /Deployment boundaries/);
  assert.match(deployGuide, /Do not copy backend, functions, tests/);
});

test("production review fixes Razorpay CSP, gated Pages deploys, and account deletion", () => {
  const html = read("index.html");
  const pages = read(".github/workflows/static.yml");
  const deletion = read("js/01-core/06-account-deletion.js");
  const controller = read("backend/src/users/users.controller.ts");
  const service = read("backend/src/users/users.service.ts");
  assert.match(html, /script-src[^;]*https:\/\/checkout\.razorpay\.com/);
  assert.match(pages, /needs: verify/);
  assert.match(pages, /npm run test:backend/);
  assert.match(deletion, /window\.API\.deleteBackendAccount/);
  assert.match(controller, /@Delete\(\)/);
  assert.match(service, /deleteMany\(\{ firebaseUid: token\.uid \}\)/);
  assert.match(service, /deleteUser\(token\.uid\)/);
});

test("shared workspaces and wallets use member-scoped subcollections", () => {
  const rules = read("firestore.rules");
  const workspace = read("js/04-ai-calendar/03-workspace.js");
  const wallet = read("js/09-new-features/02-family-wallet.js");
  assert.match(rules, /match \/tasks\/\{taskId\}/);
  assert.match(rules, /match \/entries\/\{entryId\}/);
  assert.doesNotMatch(rules, /\|\| request\.auth\.token\.email\.lower\(\) in request\.resource\.data\.members/);
  assert.match(workspace, /\.collection\('tasks'\)/);
  assert.match(wallet, /\.collection\('entries'\)/);
});

test("frontend API origin is centrally configurable and account deletion is idempotent", () => {
  const config = read("js/00-foundation/01-config.js");
  const html = read("index.html");
  const service = read("backend/src/users/users.service.ts");
  assert.match(html, /<meta name="easy-life-api-base" content="">/);
  assert.match(config, /meta\[name="easy-life-api-base"\]/);
  assert.match(config, /root\.EASY_LIFE_API_BASE_URL/);
  assert.match(service, /auth\/user-not-found/);
  assert.match(service, /deleteStandaloneUserRecords/);
});

test("frontend API no longer rejects the sole NestJS Render service origin", () => {
  const service = read("js/00-foundation/03-services.js");
  const render = read("render.yaml");
  assert.match(render, /name: reminder-demo5[\s\S]*?rootDir: backend/);
  assert.match(service, /fetch\(baseUrl \+ '\/api\/v1\/me'/);
  assert.equal((service.match(/credentials: 'omit'/g) || []).length, 2);
  assert.doesNotMatch(service, /The Express admin service is not the NestJS API/);
});

test("production build receives the API origin and shared subcollections enforce ownership", () => {
  const build = read("build.js");
  const pages = read(".github/workflows/static.yml");
  const rules = read("firestore.rules");
  const workspace = read("js/04-ai-calendar/03-workspace.js");
  const wallet = read("js/09-new-features/02-family-wallet.js");
  assert.match(build, /EASY_LIFE_API_BASE_URL/);
  assert.match(build, /apiOrigin\.protocol !== "https:"/);
  assert.match(pages, /EASY_LIFE_API_BASE_URL: \$\{\{ vars\.EASY_LIFE_API_BASE_URL \}\}/);
  assert.match(rules, /request\.resource\.data\.addedByUid == request\.auth\.uid/);
  assert.match(rules, /request\.resource\.data\.paidByUid == request\.auth\.uid/);
  assert.match(workspace, /addedByUid: currentUser\.uid/);
  assert.match(wallet, /paidByUid: currentUser\.uid/);
});

test("stylesheet cleanup removes redundant mobile overflow and labels the cascade clearly", () => {
  const styles = read("styles.css");
  assert.match(styles, /Cross-device safeguards and theme parity/);
  assert.match(styles, /LIQUID GLASS 26 — theme tokens and final surface overrides/);
  assert.match(styles, /Frontend-wide Liquid Glass surface pass: shared cards, controls, settings, and banners/);
  assert.match(styles, /#page-home \.app-container \{\s*overflow: visible/);
  assert.doesNotMatch(styles, /@media \(max-width: 600px\)[\s\S]*\.bottom-nav \{ z-index: 9000; \}/);
});

test("UI review adds auth brand, keyboard-safe navigation, and normalized dashboard surfaces", () => {
  const html = read("index.html");
  const styles = read("styles.css");
  assert.match(html, /class="auth-brand"/);
  assert.match(html, /class="[^"]*\bgoogle-signin-btn\b[^"]*"/);
  assert.match(html, /onkeydown="if\(event\.key==='Enter'\|\|event\.key===' '\)/);
  assert.match(html, /class="dashboard-section-divider"/);
  assert.match(styles, /\.dashboard-section-divider[\s\S]*linear-gradient/);
  assert.match(styles, /#page-home \.tools-panel[\s\S]*liquid-surface/);
  assert.match(styles, /#bulkActionBar[\s\S]*liquid-shadow-float/);
});

test("frontend and Owner Console use cohesive semantic color palettes", () => {
  const frontend = read("styles.css");
  const owner = read("backend/public/owner/styles.css");
  assert.match(frontend, /--ui-success: #248a3d/);
  assert.match(frontend, /--ui-warning: #c77700/);
  assert.match(frontend, /--ui-danger: #d92d20/);
  assert.match(frontend, /body\.dark-mode \.toast\.success/);
  assert.match(owner, /--owner-primary-start: #91aaff/);
  assert.match(owner, /--owner-success: #74d8ad/);
  assert.match(owner, /Owner Console semantic color refinements/);
});


test("mobile floating action menu stays clear of the PWA install banner and safe-area navigation", () => {
  const styles = read("styles.css");
  const html = read("index.html");
  const settings = read("js/06-lifestyle/02-settings-core.js");
  assert.match(html, /id="mainFabBtn"/);
  assert.match(html, /id="pwaBanner"/);
  assert.match(settings, /document\.body\.classList\.add\('pwa-banner-visible'\)/);
  assert.match(styles, /UI AUDIT FIX 01 — floating action menu \+ PWA install banner/);
  assert.match(styles, /body\.pwa-banner-visible \.main-fab[\s\S]*bottom: calc\(178px/);
  assert.match(styles, /body\.pwa-banner-visible #fabItemVoice[\s\S]*bottom: calc\(412px/);
  assert.match(styles, /\.bottom-nav[\s\S]*z-index: 9000/);
  assert.match(styles, /\.pwa-banner[\s\S]*z-index: 9008/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.main-fab/);
});

test("typography loads Inter with system fallbacks and respects reduced-motion preferences", () => {
  const html = read("index.html");
  const styles = read("styles.css");
  assert.match(html, /fonts\.googleapis\.com\/css2\?family=Inter/);
  assert.match(styles, /font-family: Inter, -apple-system, BlinkMacSystemFont/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*animation-duration: \.01ms/);
});

test("install banner uses a dedicated entrance animation rather than the offline banner motion", () => {
  const styles = read("styles.css");
  assert.match(styles, /\.pwa-banner \{[\s\S]*animation: elt-install-banner-enter/);
  assert.match(styles, /@keyframes elt-install-banner-enter[\s\S]*translateY\(16px\)[\s\S]*translateY\(0\)/);
});

test("task statistics escape user-controlled category labels before HTML rendering", () => {
  const source = read("js/08-khata-family/04-planning.js");
  assert.match(source, /<span>\$\{sanitizeHTML\(cat\)\}<\/span>/);
  assert.doesNotMatch(source, /<span>\$\{cat\}<\/span>/);
});

test("project colors are validated before interpolation into inline styles", () => {
  const projects = read("js/03-wellbeing/01-notifications-projects.js");
  const detail = read("js/04-ai-calendar/03-workspace.js");
  const reminders = read("js/02-tasks/03-reminders-core.js");
  assert.match(projects, /function normalizeProjectColor\(value\)[\s\S]*\^#\[0-9a-f\]\{6\}\$/i);
  assert.match(detail, /const projectColor = normalizeProjectColor\(proj\.color\)/);
  assert.doesNotMatch(detail, /color:\$\{proj\.color\}/);
  assert.match(reminders, /const projectColor = normalizeProjectColor\(proj\.color\)/);
  assert.doesNotMatch(reminders, /background:\$\{proj\.color\}/);
});

test("React auth profile checks ignore stale account-switch responses", () => {
  const auth = read("web/src/components/auth-gate.tsx");
  assert.match(auth, /let authGeneration = 0/);
  assert.match(auth, /const generation = \+\+authGeneration/);
  assert.match(auth, /generation === authGeneration && firebaseAuth\.currentUser\?\.uid === nextUser\.uid/);
});

test("project list rendering escapes emoji and validates stored IDs and colors", () => {
  const source = read("js/03-wellbeing/01-notifications-projects.js");
  assert.match(source, /sanitizeHTML\(p\.emoji\|\|''\)/);
  assert.match(source, /Number\.isSafeInteger\(projectId\)/);
  assert.doesNotMatch(source, /background:\$\{p\.color\}/);
  assert.doesNotMatch(source, /<span style="font-size:18px;">\$\{p\.emoji\}<\/span>/);
  assert.doesNotMatch(source, /filterByProject\(\$\{p\.id\}\)/);
});

test("Quick Access pins only invoke predefined actions and never render stored code as inline handlers", () => {
  const source = read("js/08-khata-family/02-more-page.js");
  assert.match(source, /const MORE_PIN_ACTIONS = Object\.freeze/);
  assert.match(source, /value\.action !== action/);
  assert.match(source, /function invokeMorePinAction\(id\)/);
  assert.doesNotMatch(source, /onclick="\$\{p\.action\}"/);
  assert.match(source, /data-pin-id="\$\{p\.id\}"/);
});

test("print export escapes profile names and task priority values", () => {
  const source = read("js/08-khata-family/02-more-page.js");
  assert.match(source, /sanitizeHTML\(userName\|\|'User'\)/);
  assert.match(source, /sanitizeHTML\(String\(r\.priority\|\|'medium'\)\)/);
});

test("shift, automation and medicine renderers escape persisted values and validate style or handler inputs", () => {
  const shifts = read("js/05-work-finance/01-shifts.js");
  const automation = read("js/07-automation/01-rules-notifications.js");
  const lifeAdmin = read("js/06-lifestyle/01-life-admin.js");
  assert.match(shifts, /function normalizeShiftColor\(value\)/);
  assert.match(shifts, /sanitizeHTML\(String\(nextShift\.name \|\| ''\)\)/);
  assert.match(shifts, /Number\.isSafeInteger\(shiftId\)/);
  assert.match(automation, /sanitizeHTML\(String\(trigLabels\[r\.trigger\]/);
  assert.match(automation, /Number\.isSafeInteger\(ruleId\)/);
  assert.match(lifeAdmin, /sanitizeHTML\(times\.join\(', '\)\)/);
});

test("shared task cards escape grocery quantities and bind validated IDs without inline JavaScript", () => {
  const source = read("js/03-wellbeing/02-mood-sharing.js");
  assert.match(source, /Number\(i\.qty\) > 1 \? ' ×' \+ sanitizeHTML\(String\(i\.qty\)\)/);
  assert.match(source, /data-shared-task-id="\$\{sanitizeHTML\(shareId\)\}"/);
  assert.match(source, /querySelectorAll\('\[data-shared-task-id\]'\)/);
  assert.doesNotMatch(source, /onclick="acceptSharedTask\('\$\{doc\.id\}'\)"/);
});

test("shared workspace task IDs are validated and never interpolated into inline handlers", () => {
  const source = read("js/04-ai-calendar/03-workspace.js");
  assert.match(source, /const taskId = String\(t\.id \|\| ''\)/);
  assert.match(source, /data-workspace-toggle="\$\{sanitizeHTML\(taskId\)\}"/);
  assert.match(source, /data-workspace-delete="\$\{sanitizeHTML\(taskId\)\}"/);
  assert.doesNotMatch(source, /onchange="toggleWorkspaceTask\('\$\{t\.id\}'\)"/);
  assert.doesNotMatch(source, /onclick="deleteWorkspaceTask\('\$\{t\.id\}'\)"/);
});

test("every shift schedule renderer uses validated colors and escaped labels", () => {
  const source = read("js/05-work-finance/01-shifts.js");
  assert.match(source, /normalizeShiftColor\(shift\.color\)/);
  assert.match(source, /normalizeShiftColor\(t\.color\)/);
  assert.match(source, /sanitizeHTML\(String\(shift\.name\|\|''\)\)/);
  assert.doesNotMatch(source, /background:\$\{t\.color\}/);
  assert.doesNotMatch(source, /color:\$\{shift\.color\}/);
});

test("new referral IDs use cryptographic random suffixes in both production and React auth", () => {
  const legacy = read("js/01-core/02-navigation-auth.js");
  const react = read("web/src/components/auth-gate.tsx");
  assert.match(legacy, /new Uint32Array\(10\)/);
  assert.match(legacy, /crypto\.getRandomValues\(random\)/);
  assert.match(react, /new Uint32Array\(10\)/);
  assert.match(react, /crypto\.getRandomValues\(random\)/);
});

test("shared workspace and wallet invites use 60-bit random codes with legacy compatibility", () => {
  const workspace = read("js/04-ai-calendar/03-workspace.js");
  const wallet = read("js/09-new-features/02-family-wallet.js");
  const rules = read("firestore.rules");
  assert.match(workspace, /new Uint32Array\(12\)/);
  assert.match(workspace, /crypto\.getRandomValues\(random\)/);
  assert.match(wallet, /new Uint32Array\(12\)/);
  assert.match(wallet, /crypto\.getRandomValues\(random\)/);
  assert.match(rules, /code\.matches\('\^\[A-HJ-NP-Z2-9\]\{6\}\(\[A-HJ-NP-Z2-9\]\{6\}\)\?\$'\)/);
});

test("workspace and wallet creation never overwrite an existing invite-code document", () => {
  const workspace = read("js/04-ai-calendar/03-workspace.js");
  const wallet = read("js/09-new-features/02-family-wallet.js");
  assert.match(workspace, /db\.runTransaction\(async transaction => \{[\s\S]*existing\.exists[\s\S]*transaction\.set\(workspaceRef/);
  assert.match(wallet, /db\.runTransaction\(async transaction => \{[\s\S]*existing\.exists[\s\S]*transaction\.set\(walletRef/);
});

test("global search, savings, student subjects and journal keys are safe in generated HTML", () => {
  const analytics = read("js/07-automation/02-analytics-search.js");
  const student = read("js/05-work-finance/03-student-journal.js");
  assert.match(analytics, /sanitizeHTML\(q\)/);
  assert.match(analytics, /data-search-action=/);
  assert.doesNotMatch(analytics, /onclick="\$\{r\.action\}"/);
  assert.match(analytics, /Number\.isSafeInteger\(goalId\)/);
  assert.match(analytics, /Number\.isSafeInteger\(dependencyId\)/);
  assert.match(student, /subjectColor=typeof s\.color==='string'/);
  assert.match(student, /escInline\(date\)/);
});

test("birthday, chore and quick-note renderers validate IDs, labels and colors", () => {
  const source = read("js/06-lifestyle/02-settings-core.js");
  assert.match(source, /Number\.isSafeInteger\(birthdayId\)/);
  assert.match(source, /Number\.isSafeInteger\(choreId\)/);
  assert.match(source, /sanitizeHTML\(String\(ch\.lastDone\)\)/);
  assert.match(source, /Number\.isSafeInteger\(noteId\)/);
  assert.match(source, /noteColor = typeof n\.color === 'string'/);
  assert.doesNotMatch(source, /background:\$\{n\.color/);
});

test("recipe planner escapes quantities and validates stored recipe and shopping IDs", () => {
  const source = read("js/09-new-features/06-recipe-planner.js");
  assert.match(source, /sanitizeHTML\(String\(ing\.qty \?\? ''\)\)/);
  assert.match(source, /Number\.isSafeInteger\(recipeId\)/);
  assert.match(source, /Number\.isSafeInteger\(itemId\)/);
  assert.match(source, /sanitizeHTML\(String\(i\.qty\)\)/);
  assert.match(source, /escInline\(d\)/);
});

test("health and sleep dashboards normalize stored numeric values before rendering", () => {
  const health = read("js/06-lifestyle/05-health-dashboard.js");
  const sleep = read("js/03-wellbeing/03-sleep-and-tasks.js");
  assert.match(health, /Number\.isInteger\(moodValue\)/);
  assert.match(health, /Number\.isFinite\(sleepValue\)/);
  assert.match(health, /Number\.isFinite\(waterValue\)/);
  assert.match(sleep, /const rawHours = Number\(sleepLog\[date\]\)/);
});

test("cycle tracker validates persisted dates, settings and symptom arrays", () => {
  const source = read("js/09-new-features/01-cycle-tracker.js");
  assert.match(source, /const isValidDate = value =>/);
  assert.match(source, /stored\?\.avgCycleLength/);
  assert.match(source, /field !== 'avgCycleLength' && field !== 'avgPeriodLength'/);
  assert.match(source, /Array\.isArray\(todaySymptoms\)/);
});

test("habit list rendering validates IDs and numeric streaks", () => {
  const source = read("js/02-tasks/02-habits.js");
  assert.match(source, /const habitId = Number\(habit\.id\)/);
  assert.match(source, /const streakValue = Number\(habit\.streak\)/);
  assert.doesNotMatch(source, /\$\{habit\.id\}/);
  assert.doesNotMatch(source, /\$\{habit\.streak\}/);
});

test("extended reports normalize persisted streak, mood and sleep metrics", () => {
  const source = read("js/02-tasks/01-reminders-utils.js");
  assert.match(source, /Number\(moodLog\[d\]\)/);
  assert.match(source, /Number\(sleepLog\[d\]\)/);
  assert.match(source, /const safeStreak = Number\.isFinite\(streak\)/);
});

test("print report renders only normalized numeric habit streaks", () => {
  const source = read("js/08-khata-family/02-more-page.js");
  assert.match(source, /const streakValue = Number\(h\.streak\)/);
  assert.doesNotMatch(source, /\$\{h\.streak\|\|0\}/);
});

test("fitness and widget dashboards normalize numeric metrics and reject inherited widget keys", () => {
  const fitness = read("js/09-new-features/03-fitness-log.js");
  const widgets = read("js/09-new-features/05-widget-page.js");
  assert.match(fitness, /const steps = Number\(e\.steps\)/);
  assert.match(fitness, /Number\.isFinite\(calories\)/);
  assert.match(widgets, /hasOwnProperty\.call\(AVAILABLE_WIDGETS, k\)/);
  assert.match(widgets, /Number\.isFinite\(Number\(h\.streak\)\)/);
});

test("finance renderers escape persisted dates and coerce action IDs and percentages", () => {
  const source = read("js/05-work-finance/02-finance.js");
  assert.match(source, /sanitizeHTML\(String\(e\.date\|\|''\)\)/);
  assert.match(source, /sanitizeHTML\(String\(b\.due\|\|''\)\)/);
  assert.match(source, /Number\(e\.id\)/);
  assert.match(source, /Number\(b\.id\)/);
  assert.match(source, /Number\.isFinite\(Number\(e\.returnPct\)\)/);
});

test("weekly planner and habit calendar validate task IDs, habit IDs and streak values", () => {
  const source = read("js/08-khata-family/04-planning.js");
  assert.match(source, /const taskId = Number\(t\.id\)/);
  assert.match(source, /const habitId = Number\(habit\.id\)/);
  assert.match(source, /Number\.isFinite\(streakValue\)/);
  assert.match(source, /Number\(h\.id\) === Number\(habitId\)/);
});

test("student exam cards validate stored IDs before adding inline actions", () => {
  const source = read("js/05-work-finance/03-student-journal.js");
  assert.match(source, /const examId=Number\(e\.id\)/);
  assert.match(source, /deleteExam\(\$\{examId\}\)/);
});

test("life-admin renders persisted shopping, travel and medicine values safely", () => {
  const source = read("js/06-lifestyle/01-life-admin.js");
  assert.match(source, /toggleMedTaken\(\$\{Number\(m\.id\)\}\)/);
  assert.match(source, /toggleShopItem\('\$\{lnAttr\}',\$\{Number\(i\.id\)\}\)/);
  assert.match(source, /sanitizeHTML\(String\(t\.from\|\|''\)\)/);
  assert.match(source, /sanitizeHTML\(String\(item\.cat\|\|''\)\.split\(' '\)\[0\]\)/);
});

test("life events and subscriptions validate colors, amounts and action IDs", () => {
  const source = read("js/06-lifestyle/01-life-admin.js");
  assert.match(source, /eventColor=typeof e\.color==='string'/);
  assert.match(source, /deleteLifeEvent\(\$\{eventId\}\)/);
  assert.match(source, /const safeAmount=Number\.isFinite\(amount\)/);
  assert.match(source, /deleteSub\(\$\{subId\}\)/);
});

test("ledger party and entry IDs are validated before inline actions", () => {
  const source = read("js/08-khata-family/01-khata.js");
  assert.match(source, /const partyId = Number\(p\.id\)/);
  assert.match(source, /openKhataPartyModal\(\$\{partyId\}\)/);
  assert.match(source, /const entryId = Number\(e\.id\)/);
  assert.match(source, /deleteKhataEntry\(\$\{entryId\}\)/);
});

test("untrusted persisted maps are copied without Object.assign prototype setters", () => {
  const config = read("js/00-foundation/01-config.js");
  const bootstrap = read("js/01-core/01-bootstrap.js");
  const wallet = read("js/09-new-features/02-family-wallet.js");
  const cloudSync = read("web/src/lib/cloud-sync.ts");
  assert.match(config, /\.\.\.loadStoredFlags\(\)/);
  assert.match(bootstrap, /const fixed = \{ \.\.\.r \}/);
  assert.match(wallet, /\.\.\.\(data\.memberNames \|\| \{\}\)/);
  assert.match(wallet, /const normalized = \{ \.\.\.data, entries \}/);
  assert.match(cloudSync, /Object\.create\(null\)/);
});

test("recycle bin validates stored IDs and deletion timestamps", () => {
  const source = read("js/02-tasks/04-recycle-bin.js");
  assert.match(source, /const binId = Number\(entry\.binId\)/);
  assert.match(source, /const deletedAt = Number\(entry\.deletedAt\)/);
  assert.match(source, /restoreFromRecycleBin\(\$\{binId\}\)/);
  assert.match(source, /permanentlyDeleteFromBin\(\$\{binId\}\)/);
});

test("reminder cards validate persisted IDs, repeat metadata and subtasks", () => {
  const source = read("js/02-tasks/03-reminders-core.js");
  assert.match(source, /const reminderId = Number\(reminder\.id\)/);
  assert.match(source, /Number\.isSafeInteger\(reminderId\)/);
  assert.match(source, /const repeatType = typeof reminder\.repeat === 'string'/);
  assert.match(source, /const subtasks = Array\.isArray\(reminder\.subtasks\) \? reminder\.subtasks\.filter/);
  assert.doesNotMatch(source, /onclick="deleteReminder\(\$\{reminder\.id\}\)"/);
});

test("family member ID input supports the strengthened identifier length", () => {
  const html = read("index.html");
  assert.match(html, /id="familyMemberIdInput"[^>]*maxlength="32"/);
});

test("family member lookup refuses ambiguous legacy public IDs", () => {
  const source = read("js/08-khata-family/03-family-profile.js");
  assert.match(source, /where\('uniqueId', '==', id\)\.limit\(2\)/);
  assert.match(source, /snap\.size === 1/);
  assert.match(source, /snap\.size > 1/);
});

test("account deletion removes all user-scoped standalone Firebase records", () => {
  const source = read("backend/src/users/users.service.ts");
  assert.match(source, /collection\('payment_order_usage'\)\.doc\(uid\)\.delete\(\)/);
  assert.match(source, /collection\('referral_claims'\)\.doc\(uid\)\.delete\(\)/);
  assert.match(source, /\['crash_reports', 'processed_payments', 'push_deliveries'\]/);
});

test("recycle bin and webhook renderers validate persisted record shapes", () => {
  const recycle = read("js/02-tasks/04-recycle-bin.js");
  const webhooks = read("js/09-new-features/04-webhooks.js");
  assert.match(recycle, /entry\.type !== 'habit' && entry\.type !== 'reminder'/);
  assert.match(recycle, /!entry\.item \|\| typeof entry\.item !== 'object'/);
  assert.match(webhooks, /typeof w\.label !== 'string'/);
  assert.match(webhooks, /data-hook-index="\$\{hookIndex\}"/);
  assert.match(webhooks, /Array\.isArray\(log\) \? log : \[\]/);
});

test("billing history normalizes Firestore timestamps and amounts", () => {
  const source = read("js/09-new-features/14-subscription-page.js");
  assert.match(source, /p\.createdAt\.toDate\(\)/);
  assert.match(source, /Number\.isFinite\(amount\) && amount >= 0/);
  assert.match(source, /typeof p\.status === 'string'/);
});

test("milestone, overtime and attendance actions validate stored IDs", () => {
  const workspace = read("js/04-ai-calendar/03-workspace.js");
  const shifts = read("js/05-work-finance/01-shifts.js");
  const lifeAdmin = read("js/06-lifestyle/01-life-admin.js");
  assert.match(workspace, /const milestoneId = Number\(m\.id\)/);
  assert.match(workspace, /const dateLabel = Number\.isFinite\(milestoneDate\.getTime\(\)\)/);
  assert.match(shifts, /const overtimeId = Number\(e\.id\)/);
  assert.match(shifts, /Number\.isFinite\(hours\) && hours >= 0/);
  assert.match(lifeAdmin, /const subjectId=Number\(s\.id\)/);
  assert.match(lifeAdmin, /!\['P','A','H'\]\.includes\(status\)/);
});

test("notification centre and emergency contacts validate stored IDs and values", () => {
  const notifications = read("js/07-automation/01-rules-notifications.js");
  const contacts = read("js/06-lifestyle/07-emergency-contacts.js");
  assert.match(notifications, /const notifId = Number\(n\.id\)/);
  assert.match(notifications, /hasOwnProperty\.call\(colors, n\.type\)/);
  assert.match(notifications, /const safeId = Number\(id\)/);
  assert.match(contacts, /const contactId = Number\(ct\.id\)/);
  assert.match(contacts, /ct\.phone\.replace\(\/\[\^\+0-9\(\)\. -\]\/g, ''\)/);
});

test("attendance date validation accepts YYYY-MM-DD and normalizes delete IDs", () => {
  const source = read("js/06-lifestyle/01-life-admin.js");
  assert.match(source, /!\/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/\.test\(dateStr\)/);
  assert.match(source, /function deleteAttSubject\(id\)\{const safeId=Number\(id\)/);
  assert.match(source, /Number\(x\.id\)!==safeId/);
});

test("local feature stores reject malformed collection containers and calendar dates", () => {
  const recycle = read("js/02-tasks/04-recycle-bin.js");
  const webhooks = read("js/09-new-features/04-webhooks.js");
  const contacts = read("js/06-lifestyle/07-emergency-contacts.js");
  const lifeAdmin = read("js/06-lifestyle/01-life-admin.js");
  const planning = read("js/08-khata-family/04-planning.js");
  assert.match(recycle, /Array\.isArray\(bin\) \? bin\.filter/);
  assert.match(webhooks, /Array\.isArray\(stored\) \? stored\.filter/);
  assert.match(contacts, /Array\.isArray\(stored\) \? stored\.filter/);
  assert.match(lifeAdmin, /subjects:Array\.isArray\(stored\.subjects\)/);
  assert.match(lifeAdmin, /trips:Array\.isArray\(stored\.trips\)/);
  assert.match(planning, /\\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$/);
});

test("account deletion removes a user's shared workspace and wallet contributions in bounded batches", () => {
  const source = read("backend/src/users/users.service.ts");
  assert.match(source, /collectionGroup\('tasks'\)\.where\('addedByUid', '==', uid\)/);
  assert.match(source, /collectionGroup\('entries'\)\.where\('paidByUid', '==', uid\)/);
  assert.match(source, /offset \+= 450/);
  assert.match(source, /deleteRefsInBatches\(db, contributionRefs\)/);
});

test("core reminder and navigation behavior no longer depends on redundant override wrappers", () => {
  const reminders = read("js/02-tasks/03-reminders-core.js");
  const engagement = read("js/07-automation/03-engagement-reports.js");
  const navigation = read("js/01-core/02-navigation-auth.js");
  const more = read("js/08-khata-family/02-more-page.js");
  const notifications = read("js/03-wellbeing/01-notifications-projects.js");
  const family = read("js/08-khata-family/03-family-profile.js");
  assert.match(reminders, /r\.updatedAt = Date\.now\(\)/);
  assert.doesNotMatch(engagement, /_origToggleStatus|_origLoadReminders/);
  assert.match(navigation, /typeof updateMorePageLabel === 'function'/);
  assert.doesNotMatch(more, /_origSwitchPage/);
  assert.match(notifications, /typeof isQuietHours === 'function' && isQuietHours\(\)/);
  assert.doesNotMatch(family, /_origShowPush|_origCheckMorning/);
});

test("birthday, chore and quick-note helpers validate stored record shapes and IDs", () => {
  const source = read("js/06-lifestyle/02-settings-core.js");
  assert.match(source, /typeof b\.date !== 'string'/);
  assert.match(source, /date\.toISOString\(\)\.slice\(0,10\) === b\.date/);
  assert.match(source, /Array\.isArray\(stored\) \? stored\.filter\(item => item && typeof item === 'object'\)/);
  assert.match(source, /function toggleChore\(id\)[\s\S]*?Number\(x\.id\) === safeId/);
  assert.match(source, /function pinNote\(id\)[\s\S]*?Number\(x\.id\)===safeId/);
});

test("finance student journal and lifestyle getters normalize stored collection shapes", () => {
  const finance = read("js/05-work-finance/02-finance.js");
  const student = read("js/05-work-finance/03-student-journal.js");
  const life = read("js/06-lifestyle/01-life-admin.js");
  const settings = read("js/06-lifestyle/02-settings-core.js");
  assert.match(finance, /Array\.isArray\(data\[key\]\)\?data\[key\]\.filter/);
  assert.match(student, /exams:Array\.isArray\(data\.exams\)/);
  assert.match(student, /subjects:Array\.isArray\(data\.subjects\)/);
  assert.match(student, /!Array\.isArray\(stored\)\?stored:\{\}/);
  assert.match(life, /Object\.fromEntries\(Object\.entries\(rawLists\)/);
  assert.match(life, /function getMeds\(\)\{const stored=safeStorage/);
  assert.match(settings, /function getPomoHistory\(\) \{ const stored = safeStorage/);
});

test("rewards widgets savings goals and dependencies normalize stored arrays", () => {
  const rewards = read("js/07-automation/04-gamification.js");
  const widgets = read("js/09-new-features/05-widget-page.js");
  const analytics = read("js/07-automation/02-analytics-search.js");
  assert.match(rewards, /function getRewards\(\) \{ const stored = safeStorage/);
  assert.match(widgets, /Array\.isArray\(stored\)[\s\S]*stored\.filter\(key => typeof key === 'string'\)/);
  assert.match(analytics, /function getSavingsGoals\(\) \{ const stored = safeStorage/);
  assert.match(analytics, /const deps = Array\.isArray\(storedDeps\)/);
});

test("fitness recipe and family feature getters validate collection shapes", () => {
  const fitness = read("js/09-new-features/03-fitness-log.js");
  const recipes = read("js/09-new-features/06-recipe-planner.js");
  const family = read("js/08-khata-family/03-family-profile.js");
  assert.match(fitness, /function getFitnessLog\(\) \{ const stored = safeStorage/);
  assert.match(recipes, /function getRecipes\(\) \{ const stored = safeStorage/);
  assert.match(recipes, /function getMealPlan\(\) \{ const stored = safeStorage/);
  assert.match(recipes, /function getShoppingList\(\) \{ const stored = safeStorage/);
  assert.match(family, /function getFamilyMembers\(\) \{ const stored = safeStorage/);
});

test("shift configuration normalizes malformed types patterns overrides and reminder settings", () => {
  const source = read("js/05-work-finance/01-shifts.js");
  assert.match(source, /const defaults = \{/);
  assert.match(source, /Number\.isSafeInteger\(Number\(type\.id\)\)/);
  assert.match(source, /validTypeIds\.has\(id\)/);
  assert.match(source, /Object\.fromEntries\(Object\.entries\(stored\.overrides\)/);
  assert.match(source, /reminderMinutes <= 1440/);
});

test("smart notification settings validate booleans and 24-hour time values", () => {
  const source = read("js/08-khata-family/03-family-profile.js");
  assert.match(source, /const validTime = value => typeof value === 'string'/);
  assert.match(source, /quietFrom: validTime\(stored\.quietFrom\)/);
  assert.match(source, /quietTo: validTime\(stored\.quietTo\)/);
  assert.match(source, /morning: typeof stored\.morning === 'boolean'/);
});

test("ledger storage getter validates party and entry arrays", () => {
  const source = read("js/08-khata-family/01-khata.js");
  assert.match(source, /parties: Array\.isArray\(stored\.parties\)/);
  assert.match(source, /entries: Array\.isArray\(stored\.entries\)/);
});

test("active workspace and family wallet metadata are validated before use", () => {
  const workspace = read("js/04-ai-calendar/03-workspace.js");
  const wallet = read("js/09-new-features/02-family-wallet.js");
  assert.match(workspace, /function getActiveWorkspace\(\)/);
  assert.match(workspace, /typeof active\.code !== 'string'/);
  assert.match(workspace, /getActiveWorkspace\(\);/);
  assert.match(wallet, /function getActiveFamilyWallet\(\)/);
  assert.match(wallet, /typeof active\.code !== 'string'/);
  assert.match(wallet, /getActiveFamilyWallet\(\);/);
});

test("Render API deployment installs the exact locked dependency graph", () => {
  const render = read("render.yaml");
  assert.match(render, /buildCommand: npm ci --include=dev && npm run build/);
});

test("dependency audit checks the committed lockfiles without rewriting them", () => {
  const workflow = read(".github/workflows/static.yml");
  assert.match(workflow, /npm audit --prefix "\$app" --json/);
  assert.doesNotMatch(workflow, /npm install --prefix "\$app" --package-lock-only/);
});

test("global search and engagement reports guard malformed text and numeric fields", () => {
  const search = read("js/07-automation/02-analytics-search.js");
  const engagement = read("js/07-automation/03-engagement-reports.js");
  const settings = read("js/06-lifestyle/02-settings-core.js");
  assert.match(search, /typeof r\.task === 'string'/);
  assert.match(search, /typeof e\.text === 'string'/);
  assert.match(settings, /typeof n\.text === 'string'/);
  assert.match(engagement, /String\(a\.expiry \|\| ''\)\.localeCompare/);
  assert.match(engagement, /Number\.isFinite\(cost\) && cost >= 0/);
  assert.match(engagement, /Number\(w\.id\) !== safeId/);
});

test("recurring expenses are validated before generating finance entries", () => {
  const source = read("js/07-automation/03-engagement-reports.js");
  assert.match(source, /typeof e\.name !== 'string'/);
  assert.match(source, /Number\.isFinite\(amount\) \|\| amount <= 0/);
  assert.match(source, /\['daily', 'weekly', 'monthly'\]\.includes\(e\.freq\)/);
  assert.match(source, /addExpenseEntry\(e\.name\.trim\(\), amount/);
});

test("fractional reminder and shopping IDs remain valid across render and action handlers", () => {
  const reminders = read("js/02-tasks/03-reminders-core.js");
  const search = read("js/07-automation/02-analytics-search.js");
  const planner = read("js/08-khata-family/04-planning.js");
  const settings = read("js/06-lifestyle/02-settings-core.js");
  const recipes = read("js/09-new-features/06-recipe-planner.js");
  assert.match(reminders, /Number\.isFinite\(reminderId\)/);
  assert.match(search, /Number\.isFinite\(resultId\)/);
  assert.match(search, /Number\.isFinite\(blocked\)/);
  assert.match(planner, /Number\.isFinite\(taskId\)/);
  assert.match(settings, /Number\.isFinite\(taskId\)/);
  assert.match(recipes, /Number\.isFinite\(itemId\)/);
  assert.match(recipes, /Number\(i\.id\) === safeId/);
});

test("recycle bin preserves fractional generated identifiers", () => {
  const source = read("js/02-tasks/04-recycle-bin.js");
  assert.match(source, /binId = Number\(entry\.binId\)/);
  assert.match(source, /Number\.isFinite\(binId\) \|\| binId < 0/);
});

test("Razorpay creates a unique receipt for each repeat purchase", () => {
  const source = read("functions/index.js");
  assert.match(source, /crypto\.randomBytes\(12\)\.toString\("hex"\)/);
  assert.match(source, /receipt,\s*notes: \{ uid: request\.auth\.uid \}/);
  assert.doesNotMatch(source, /receipt: "pro_" \+ receiptSuffix/);
});

test("permanent recycle-bin deletion syncs and removes orphan task dependencies", () => {
  const source = read("js/02-tasks/04-recycle-bin.js");
  assert.match(source, /function permanentlyDeleteFromBin[\s\S]*?syncToCloud\(\)/);
  assert.match(source, /deletedReminderIds = new Set/);
  assert.match(source, /deletedReminderIds\.has\(Number\(dep\.blocked\)\)/);
  assert.match(source, /deletedReminderIds\.has\(Number\(dep\.required\)\)/);
});

test("shopping list renderer and actions reject inherited list keys and unsafe IDs", () => {
  const source = read("js/06-lifestyle/01-life-admin.js");
  assert.match(source, /Object\.prototype\.hasOwnProperty\.call\(data\.lists, listName\)/);
  assert.match(source, /Number\.isFinite\(itemId\)/);
  assert.match(source, /Object\.prototype\.hasOwnProperty\.call\(data\.lists, list\)/);
  assert.match(source, /Number\(entry\.id\) === safeId/);
});

test("account deletion removes referral records that reference the deleted user", () => {
  const source = read("backend/src/users/users.service.ts");
  assert.match(source, /collection\('referral_claims'\)\.where\('referrerUid', '==', uid\)/);
  assert.match(source, /deleteRefsInBatches\(db, referralClaims\.docs\.map/);
  assert.match(source, /deleteRefsInBatches\(db, sharedShares\.docs\.map/);
});

test("account deletion clears referral pointers from remaining user profiles", () => {
  const source = read("backend/src/users/users.service.ts");
  assert.match(source, /collection\('users'\)\.where\('referredBy', '==', uid\)/);
  assert.match(source, /referredBy: FieldValue\.delete\(\)/);
});

test("shared membership cleanup deletes email keys literally rather than as dotted field paths", () => {
  const source = read("backend/src/users/users.service.ts");
  assert.match(source, /const nextMemberNames = memberNames[\s\S]*?\.\.\.memberNames/);
  assert.match(source, /delete nextMemberNames\[email\.toLowerCase\(\)\]/);
  assert.match(source, /memberNames: nextMemberNames/);
});

test("medicine rendering validates IDs and schedule arrays", () => {
  const source = read("js/06-lifestyle/01-life-admin.js");
  assert.match(source, /const medicineId=Number\(m\.id\)/);
  assert.match(source, /Array\.isArray\(m\.times\)/);
  assert.match(source, /Number\(x\.id\)===safeId/);
  assert.match(source, /Number\.isFinite\(quantity\)/);
});

test("vehicle reminder rendering validates IDs and deletion normalizes identifiers", () => {
  const source = read("js/06-lifestyle/01-life-admin.js");
  assert.match(source, /const vehicleId=Number\(v\.id\)/);
  assert.match(source, /deleteVehicle\(\$\{vehicleId\}\)/);
  assert.match(source, /function deleteVehicle\(id\)\{const safeId=Number\(id\)/);
  assert.match(source, /Number\(x\.id\)!==safeId/);
});

test("life event subscription and travel actions normalize stored IDs", () => {
  const source = read("js/06-lifestyle/01-life-admin.js");
  assert.match(source, /function deleteLifeEvent\(id\)\{const safeId=Number\(id\)/);
  assert.match(source, /function deleteSub\(id\)\{const safeId=Number\(id\)/);
  assert.match(source, /function deleteTrip\(id\)\{const safeId=Number\(id\)/);
  assert.match(source, /function togglePackItem\(id\)\{const safeId=Number\(id\)/);
  assert.match(source, /function deletePackItem\(id\)\{const safeId=Number\(id\)/);
});

test("recipe deletion normalizes IDs and clears matching meal-plan slots", () => {
  const source = read("js/09-new-features/06-recipe-planner.js");
  assert.match(source, /function deleteRecipe\(id\)[\s\S]*?const safeId = Number\(id\)/);
  assert.match(source, /Number\(recipe\.id\) !== safeId/);
  assert.match(source, /Number\(plan\[date\]\[slot\]\) === safeId/);
});

test("finance deletion allowlists data collections and normalizes entry IDs", () => {
  const source = read("js/05-work-finance/02-finance.js");
  assert.match(source, /const allowed=\['expenses','income','budgets','bills','emis','investments'\]/);
  assert.match(source, /Number\.isFinite\(safeId\)/);
  assert.match(source, /Number\(e\.id\)!==safeId/);
});

test("student exam and subject handlers normalize stored identifiers and study hours", () => {
  const source = read("js/05-work-finance/03-student-journal.js");
  assert.match(source, /function deleteExam\(id\)\{const safeId=Number\(id\)/);
  assert.match(source, /function logStudyHour\(id\)\{const safeId=Number\(id\)/);
  assert.match(source, /Number\(item\.id\)===safeId/);
  assert.match(source, /function deleteSubject\(id\)\{const safeId=Number\(id\)/);
});

test("ledger balance and deletion handlers normalize party and entry IDs", () => {
  const source = read("js/08-khata-family/01-khata.js");
  assert.match(source, /Number\(e\.partyId\) === safePartyId/);
  assert.match(source, /currentKhataPartyId = Number\(partyId\)/);
  assert.match(source, /Number\(e\.partyId\) === Number\(currentKhataPartyId\)/);
  assert.match(source, /function deleteKhataEntry\(entryId\)[\s\S]*?const safeId = Number\(entryId\)/);
});

test("finance summaries tolerate malformed dates and amounts", () => {
  const finance = read("js/05-work-finance/02-finance.js");
  const summary = read("js/07-automation/03-engagement-reports.js");
  assert.match(finance, /typeof e\.date==='string'&&e\.date\.startsWith\(ms\)/);
  assert.match(summary, /typeof e\.date === 'string' && e\.date\.startsWith\(ms\)/);
  assert.match(summary, /Number\.isFinite\(amount\)&&amount>=0/);
});

test("emergency contact deletion normalizes numeric identifiers", () => {
  const source = read("js/06-lifestyle/07-emergency-contacts.js");
  assert.match(source, /function deleteEmergencyContact\(id\)[\s\S]*?const safeId = Number\(id\)/);
  assert.match(source, /Number\(contact\.id\) !== safeId/);
});

test("reward deletion and redemption normalize reward identifiers", () => {
  const source = read("js/07-automation/04-gamification.js");
  assert.match(source, /function deleteReward\(id\)[\s\S]*?const safeId = Number\(id\)/);
  assert.match(source, /function redeemReward\(id\)[\s\S]*?const safeId = Number\(id\)/);
  assert.match(source, /Number\(item\.id\) === safeId/);
});

test("family wallet normalizes shared members entries and balance maps", () => {
  const source = read("js/09-new-features/02-family-wallet.js");
  assert.match(source, /members: Array\.isArray\(rawData\.members\)/);
  assert.match(source, /entries: Array\.isArray\(rawData\.entries\)/);
  assert.match(source, /const paid = Object\.create\(null\), fairShare = Object\.create\(null\)/);
  assert.match(source, /Number\.isFinite\(amount\) \|\| amount < 0/);
});

test("family wallet uses Firestore document IDs as canonical entry identifiers", () => {
  const source = read("js/09-new-features/02-family-wallet.js");
  assert.match(source, /\{ \.\.\.\(entryDoc\.data\(\) \|\| \{\}\), id: entryDoc\.id \}/);
});

test("workspace sync uses Firestore document IDs as canonical task IDs", () => {
  const source = read("js/04-ai-calendar/03-workspace.js");
  assert.match(source, /\{ \.\.\.\(taskDoc\.data\(\) \|\| \{\}\), id: taskDoc\.id \}/);
});

test("workspace task actions validate member arrays before checking membership", () => {
  const source = read("js/04-ai-calendar/03-workspace.js");
  assert.match(source, /Array\.isArray\(workspaceData\.members\) \? workspaceData\.members\.filter/);
});

test("ledger transactions reject invalid amounts and transaction types", () => {
  const source = read("js/08-khata-family/01-khata.js");
  assert.match(source, /Number\.isFinite\(amount\) \|\| amount <= 0/);
  assert.match(source, /currentKhataEntryType !== 'gave' && currentKhataEntryType !== 'got'/);
  assert.match(source, /Number\.isFinite\(Number\(e\.amount\)\) && Number\(e\.amount\) >= 0/);
});

test("family wallet entry actions validate membership arrays and user email", () => {
  const source = read("js/09-new-features/02-family-wallet.js");
  assert.match(source, /const members = Array\.isArray\(data\.members\)/);
  assert.match(source, /typeof currentUser\.email === 'string'/);
  assert.match(source, /splitAmong: members/);
});

test("workspace sync filters malformed legacy tasks before migration", () => {
  const source = read("js/04-ai-calendar/03-workspace.js");
  assert.match(source, /const legacyTasks = Array\.isArray\(data\.tasks\)/);
  assert.match(source, /task && typeof task === 'object'/);
  assert.match(source, /tasks = Array\.isArray\(tasks\) \? tasks\.filter/);
  assert.match(source, /if \(!container\) return/);
});

test("legacy family wallet migration validates Firestore entry document IDs", () => {
  const source = read("js/09-new-features/02-family-wallet.js");
  assert.match(source, /const legacyEntries = Array\.isArray\(data\.entries\)/);
  assert.match(source, /entry && typeof entry === 'object'/);
  assert.match(source, /\^\[A-Za-z0-9_-\]\{1,128\}\$/);
});

test("project list deletion and detail lookup normalize project IDs", () => {
  const projects = read("js/03-wellbeing/01-notifications-projects.js");
  const workspace = read("js/04-ai-calendar/03-workspace.js");
  assert.match(projects, /function deleteProject\(id\)[\s\S]*?const safeId = Number\(id\)/);
  assert.match(projects, /Number\(project\.id\) !== safeId/);
  assert.match(workspace, /function openProjectDetail\(projectId\)[\s\S]*?const safeId = Number\(projectId\)/);
  assert.match(workspace, /Number\(project\.id\) === safeId/);
});

test("project deletion preserves tasks by unassigning their removed project", () => {
  const source = read("js/03-wellbeing/01-notifications-projects.js");
  assert.match(source, /if \(Number\(reminder\.project\) === safeId\)/);
  assert.match(source, /reminder\.project = null/);
  assert.match(source, /if \(remindersChanged\) localStorage\.setItem\('reminders'/);
});

test("project detail timelines normalize milestone collections and invalid dates", () => {
  const source = read("js/04-ai-calendar/03-workspace.js");
  assert.match(source, /proj\.milestones = Array\.isArray\(proj\.milestones\)/);
  assert.match(source, /const milestones = Array\.isArray\(proj\.milestones\)/);
  assert.match(source, /filter\(date => Number\.isFinite\(date\.getTime\(\)\)\)/);
});

test("milestone creation validates dates and milestone actions normalize IDs", () => {
  const source = read("js/04-ai-calendar/03-workspace.js");
  assert.match(source, /typeof date !== 'string' \|\| !\/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\//);
  assert.match(source, /function toggleMilestone\(id\)[\s\S]*?const safeId = Number\(id\)/);
  assert.match(source, /function deleteMilestone\(id\)[\s\S]*?const safeId = Number\(id\)/);
});

test("reminder editing and push notification tolerate malformed subtasks and notes", () => {
  const source = read("js/02-tasks/03-reminders-core.js");
  assert.match(source, /const subtasks = Array\.isArray\(reminder\.subtasks\)/);
  assert.match(source, /subtasks\.forEach\(sub => addSubtaskField/);
  assert.match(source, /typeof reminder\.notes === 'string' \? reminder\.notes\.replace/);
});

test("reminder tags are type-checked before splitting", () => {
  const source = read("js/02-tasks/03-reminders-core.js");
  assert.match(source, /typeof reminder\.tags === 'string' && reminder\.tags/);
});

test("legal document revision and both consent gates stay in sync", () => {
  const terms = read("terms-of-service.html");
  const privacy = read("privacy-policy.html");
  const legacyGate = read("js/09-new-features/10-tos-gate.js");
  const reactGate = read("web/src/components/auth-gate.tsx");
  assert.match(terms, /Last updated: December 21, 2026/);
  assert.match(privacy, /Last updated: December 21, 2026/);
  assert.match(legacyGate, /CURRENT_TERMS_VERSION = '2026-12-21'/);
  assert.match(reactGate, /TERMS_VERSION = "2026-12-21"/);
  assert.match(privacy, /User-configured webhooks/);
  assert.match(privacy, /Firebase Cloud Messaging for push notifications/);
  assert.match(privacy, /MongoDB Atlas/);
  assert.match(privacy, /Render:/);
  assert.match(privacy, /verified members/);
  assert.match(privacy, /workspace tasks and family-wallet entries/);
  assert.match(privacy, /Administrative Security Audit Records/);
  assert.match(privacy, /target account UID/);
  assert.match(privacy, /owner activity audit references targeting your account/);
  assert.match(read("backend/src/users/users.service.ts"), /collection\('owner_activity'\)\.where\('targetUid', '==', uid\)/);
});

test("Owner Console markup stays compatible with the backend strict style CSP", () => {
  const html = read("backend/public/owner/index.html");
  const css = read("backend/public/owner/styles.css");
  const app = read("backend/public/owner/app.js");
  const main = read("backend/src/main.ts");
  assert.doesNotMatch(html, /\sstyle\s*=/i);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.match(html, /class="owner-login-form"/);
  assert.match(css, /\.owner-login-form\s*\{/);
  assert.match(css, /\.inline-message\.error\s*\{/);
  assert.match(css, /\.inline-message\.success\s*\{/);
  assert.doesNotMatch(app, /\.style\.[A-Za-z]+\s*=/);
  assert.match(main, /styleSrc:\s*\["'self'"\]/);
});

test("Owner activity log is backed by an authenticated server endpoint", () => {
  const html = read("backend/public/owner/index.html");
  const app = read("backend/public/owner/app.js");
  const controller = read("backend/src/admin/admin.controller.ts");
  const service = read("backend/src/admin/admin.service.ts");
  assert.match(html, /data-page="activity"/);
  assert.match(html, /id="page-activity"/);
  assert.match(app, /api\('\/api\/v1\/admin\/activity\?' \+ query\.toString\(\)\)/);
  assert.match(app, /function loadActivity\(/);
  assert.match(app, /state\.page === 'activity'\) await loadActivity\(false\)/);
  assert.match(controller, /@Get\('activity'\)/);
  assert.match(controller, /recordOwnerActivity\(/);
  assert.match(service, /collection\('owner_activity'\)/);
  assert.match(service, /orderBy\('createdAt', 'desc'\)/);
  assert.match(service, /startAfter\(cursorDoc\)/);
  assert.match(service, /nextCursor: hasMore/);
  assert.match(app, /activityNext/);
  assert.match(html, /id="activityNext"/);
});

test("crash-report and Owner activity pagination emit cursors only when another page exists", () => {
  const service = read("backend/src/admin/admin.service.ts");
  const source = read("backend/src/admin/owner-session.service.ts");
  const controller = read("backend/src/admin/owner-session.controller.ts");
  assert.match(service, /collection\('crash_reports'\)[\s\S]*?limit\(limit \+ 1\)/);
  assert.match(service, /const hasMore = snapshot\.docs\.length > limit/);
  assert.match(service, /const pageDocs = snapshot\.docs\.slice\(0, limit\)/);
  assert.match(service, /nextCursor: hasMore && last/);
  assert.match(service, /collection\('owner_activity'\)[\s\S]*?limit\(limit \+ 1\)/);
  assert.match(source, /finally\s*\{[\s\S]*?response\.clearCookie\(COOKIE/);
  assert.match(controller, /session lookup failed during logout/);
});


test("webhook storage, event names, and delivery payloads are bounded and validated", () => {
  const source = read("js/09-new-features/04-webhooks.js");
  assert.match(source, /const MAX_WEBHOOKS = 50/);
  assert.match(source, /const MAX_WEBHOOK_PAYLOAD_CHARS = 16_384/);
  assert.match(source, /function normalizeWebhook\(item\)/);
  assert.match(source, /WEBHOOK_EVENTS\.includes\(item\.event\)/);
  assert.match(source, /label\.length > 80/);
  assert.match(source, /list\.length >= MAX_WEBHOOKS/);
  assert.match(source, /\.slice\(0, MAX_WEBHOOKS\)/);
  assert.doesNotMatch(source, /stored\.map\(normalizeWebhook\)\.filter\(Boolean\)\.slice/);
  assert.match(source, /eventName === 'any'/);
  assert.match(source, /body\.length > MAX_WEBHOOK_PAYLOAD_CHARS/);
});

test("AI usage accounting fails closed when persisted counters are malformed", () => {
  const source = read("functions/index.js");
  assert.match(source, /Number\.isSafeInteger\(globalCount\)/);
  assert.match(source, /globalCount < 0/);
  assert.match(source, /Number\.isSafeInteger\(data\.count\)/);
  assert.match(source, /data\.count < 0/);
});


test("persisted error logs are shape-checked and always HTML-escaped before display", () => {
  const source = read("js/00-foundation/02-logger.js");
  assert.match(source, /Array\.isArray\(parsed\)/);
  assert.match(source, /\.slice\(-MAX_ENTRIES\)/);
  assert.match(source, /function escapeLogText\(value\)/);
  assert.match(source, /&lt;/);
  assert.doesNotMatch(source, /function \(s\) \{ return s; \}/);
});


test("widget rendering normalizes persisted streak, expense, and step values", () => {
  const source = read("js/09-new-features/05-widget-page.js");
  assert.match(source, /Number\.isSafeInteger\(streak\) && streak >= 0/);
  assert.match(source, /Array\.isArray\(d\?\.expenses\)/);
  assert.match(source, /Number\.isFinite\(amount\) && amount > 0/);
  assert.match(source, /Number\.isSafeInteger\(steps\) && steps >= 0/);
  assert.match(source, /safeSteps\.toLocaleString/);
});


test("journal rendering validates stored entries, tags, and date-key handlers", () => {
  const source = read("js/05-work-finance/03-student-journal.js");
  assert.match(source, /typeof entry\.text === 'string'/);
  assert.match(source, /Array\.isArray\(entry\.tags\)/);
  assert.match(source, /const safeDate = escInline\(date\)/);
  assert.match(source, /Number\.isInteger\(moodIndex\)/);
  assert.match(source, /const dateSet = new Set\(dates\)/);
  assert.match(source, /dateSet\.has\(formatDateLocal\(d\)\)/);
});


test("inline JavaScript string arguments also escape HTML attribute double quotes", () => {
  const source = read("js/01-core/01-bootstrap.js");
  assert.match(source, /\.replace\(\/&\/g, '&amp;'\)[\s\S]*?\.replace\(\/"\/g, '&quot;'\)/);
});


test("grocery sharing closes the dialog only after a successful share", () => {
  const source = read("js/03-wellbeing/02-mood-sharing.js");
  assert.match(source, /if \(shared\) closeModal\('shareTaskModal'\)/);
  assert.match(source, /return true;[\s\S]*?return false;/);
});


test("shift configuration validates persisted time strings before reminder generation", () => {
  const source = read("js/05-work-finance/01-shifts.js");
  assert.match(source, /function validShiftTime\(value\)/);
  assert.match(source, /start: start && end \? start : null/);
  assert.match(source, /end: start && end \? end : null/);
  assert.match(source, /Number\.isInteger\(reminder\) && reminder >= 0 && reminder <= 1440/);
});
