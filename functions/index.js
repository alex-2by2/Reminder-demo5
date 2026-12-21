/**
 * Master Reminder App — Cloud Functions
 * ============================================================================
 * Server-side Gemini AI proxy.
 *
 * WHY THIS EXISTS: the client code previously called Google's Gemini API
 * directly from the browser, which meant every single user had to create
 * their own Google AI Studio account, generate their own API key, and paste
 * it into Settings before any AI feature would work. That's fine for one
 * developer testing their own app; it's not something a real user base will
 * ever do. This function holds ONE API key (yours, stored as a secret — never
 * shipped to the browser), verifies the caller is a logged-in user via
 * Firebase Auth, enforces a daily per-user limit so one account can't run up
 * your entire Gemini bill, and returns the result.
 *
 * DEPLOY:
 *   firebase functions:secrets:set GEMINI_API_KEY
 *   firebase deploy --only functions
 *
 * CLIENT-SIDE STATUS: already migrated. js/04-ai-calendar/01-ai-assistant.js's
 * callGeminiAI() calls this function via functions.httpsCallable('callGeminiProxy')
 * — there is no direct generativelanguage.googleapis.com call left in the
 * client, and no API key ships to the browser. Nothing further to do here.
 * ============================================================================
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret } = require("firebase-functions/params");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");
const crypto = require("crypto");
const { CLAIM_LEASE_MS, deliveryDocumentId, canClaimDelivery, isInvalidFcmTokenError, buildReminderPush } = require("./push-delivery");
const { isRazorpayOrderId, isRazorpayPaymentId, isValidRazorpaySignature } = require("./payment-security");

admin.initializeApp();
const db = admin.firestore();

setGlobalOptions({ maxInstances: 10, region: "us-central1" });

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");

const GLOBAL_DAILY_LIMIT = 500; // Shared safety budget; adjust deliberately for production traffic.
const DAILY_LIMIT = 50; // calls per user per day — generous for real use, cheap to raise/lower later
const MAX_PROMPT_CHARS = 8000; // defensive cap so nobody can send a huge prompt and inflate cost

function todayStr() {
  return new Date().toISOString().split("T")[0]; // YYYY-MM-DD (UTC)
}

/**
 * Atomically checks-and-increments today's usage count for this user.
 * Throws HttpsError('resource-exhausted') if they're over the daily limit.
 */
async function checkAndIncrementUsage(uid) {
  const ref = db.collection("ai_usage").doc(uid);
  const today = todayStr();
  const globalRef = db.collection("ai_global_usage").doc(today);

  await db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    const globalDoc = await tx.get(globalRef);
    const globalCount = globalDoc.exists ? globalDoc.data()?.count : 0;
    if (!Number.isSafeInteger(globalCount) || globalCount < 0) {
      throw new HttpsError("internal", "AI usage data is invalid. Please contact support.");
    }
    if (globalCount >= GLOBAL_DAILY_LIMIT) throw new HttpsError("resource-exhausted", "Daily AI capacity reached. Try again tomorrow.");

    const data = doc.exists ? doc.data() : null;
    if (data && data.date === today && (!Number.isSafeInteger(data.count) || data.count < 0)) {
      throw new HttpsError("internal", "AI usage data is invalid. Please contact support.");
    }

    tx.set(globalRef, { count: globalCount + 1 });
    if (!data || data.date !== today) {
      // First call today (or first call ever) — reset the counter.
      tx.set(ref, { date: today, count: 1 });
      return;
    }

    if (data.count >= DAILY_LIMIT) {
      throw new HttpsError(
        "resource-exhausted",
        `Daily AI limit reached (${DAILY_LIMIT}/day). Try again tomorrow.`
      );
    }

    tx.update(ref, { count: data.count + 1 });
  });
}

exports.callGeminiProxy = onCall(
  { secrets: [GEMINI_API_KEY] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "You must be signed in to use AI features.");
    }

    const prompt = request.data?.prompt;
    if (!prompt || typeof prompt !== "string") {
      throw new HttpsError("invalid-argument", "Missing prompt.");
    }
    if (prompt.length > MAX_PROMPT_CHARS) {
      throw new HttpsError("invalid-argument", `Prompt too long (max ${MAX_PROMPT_CHARS} characters).`);
    }

    await checkAndIncrementUsage(request.auth.uid);

    const apiKey = GEMINI_API_KEY.value();
    let response;
    try {
      response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
          signal: AbortSignal.timeout(30_000),
        }
      );
    } catch (error) {
      console.error("Gemini API request failed:", error?.name || "network-error");
      throw new HttpsError("unavailable", "AI service is temporarily unavailable. Please try again.");
    }

    let data;
    try {
      data = await response.json();
    } catch (_error) {
      throw new HttpsError("unavailable", "AI service returned an unreadable response.");
    }
    if (!response.ok || data?.error) {
      console.error("Gemini API returned an unsuccessful response:", response.status);
      throw new HttpsError("unavailable", "AI service could not complete the request.");
    }

    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new HttpsError("internal", "Gemini returned an empty response.");
    }

    return { text: text.trim() };
  }
);

/**
 * ============================================================================
 * WEB PUSH — scheduled reminder sender.
 * ============================================================================
 * Runs every 5 minutes, scans every user's `reminders` array for anything due
 * in the next 5-minute window that hasn't already been pushed, and sends a
 * Firebase Cloud Messaging push to every token they've registered (see
 * js/09-new-features/11-web-push.js). Reads db.collection("users") directly
 * via the Admin SDK, which bypasses Firestore rules entirely (that's fine —
 * rules only govern client access, not server code you control).
 *
 * COST/SCALE NOTE: this does a full collection scan every 5 minutes. Fine for
 * a personal app or a few hundred users; if this app grows into the tens of
 * thousands of users, this should move to per-user scheduling (e.g. a
 * Firestore-triggered function that schedules a one-off Cloud Task per
 * reminder) instead of a blanket poll. Flagging that now rather than
 * pretending this scales infinitely.
 *
 * DEPLOY: firebase deploy --only functions
 * ============================================================================
 */
function parseReminderTimestamp(value, timeZone) {
  if (typeof value !== "string" || !value) return NaN;
  // ISO timestamps with an explicit UTC/offset suffix are unambiguous.
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) return Date.parse(value);

  // datetime-local values have no offset. Interpret them in the time zone
  // captured by the browser; older records default to the app's primary zone.
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) return Date.parse(value);
  const [, year, month, day, hour, minute, second = "0"] = match;
  const wallClockUtc = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);

  function convertInZone(zone) {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
    });
    let guess = wallClockUtc;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const parts = Object.fromEntries(formatter.formatToParts(new Date(guess))
        .filter((part) => part.type !== "literal")
        .map((part) => [part.type, part.value]));
      const renderedAsUtc = Date.UTC(
        +parts.year, +parts.month - 1, +parts.day,
        +parts.hour, +parts.minute, +parts.second
      );
      const nextGuess = wallClockUtc - (renderedAsUtc - guess);
      if (nextGuess === guess) break;
      guess = nextGuess;
    }
    return guess;
  }

  const zone = typeof timeZone === "string" && timeZone ? timeZone : "Asia/Kolkata";
  try {
    return convertInZone(zone);
  } catch (_error) {
    // An invalid saved time zone should not crash the scheduled job.
    return convertInZone("Asia/Kolkata");
  }
}

exports.sendDueReminderPushes = onSchedule("every 5 minutes", async () => {
  const now = Date.now();
  const windowStart = now - 10 * 60 * 1000;
  const windowEnd = now + 5 * 60 * 1000;
  const usersSnap = await db.collection("users").get();
  const messaging = admin.messaging();

  for (const userDoc of usersSnap.docs) {
    const data = userDoc.data();
    const tokens = Array.isArray(data.fcmTokens) ? [...new Set(data.fcmTokens.filter(
      (token) => typeof token === "string" && token
    ))] : [];
    const reminders = Array.isArray(data.reminders) ? data.reminders : [];
    if (!tokens.length || !reminders.length) continue;

    for (const reminder of reminders) {
      if (!reminder || typeof reminder !== "object" || Array.isArray(reminder)) continue;
      const hasValidReminderId = (typeof reminder.id === "string" && reminder.id.trim().length > 0)
        || (typeof reminder.id === "number" && Number.isFinite(reminder.id));
      if (!hasValidReminderId || reminder.archived || reminder.status === "completed" || reminder.pushSent) continue;
      const scheduledAt = parseReminderTimestamp(reminder.time, reminder.timeZone);
      if (!Number.isFinite(scheduledAt) || scheduledAt < windowStart || scheduledAt > windowEnd) continue;

      for (const token of tokens) {
        const deliveryId = deliveryDocumentId(reminder.id, scheduledAt, token);
        const deliveryRef = db.collection("push_deliveries").doc(deliveryId);
        const leaseId = crypto.randomUUID();
        const leaseUntil = Date.now() + CLAIM_LEASE_MS;
        let candidate = null;

        // Claim one reminder/device pair atomically. Delivery state lives in a
        // separate collection so whole-array client sync cannot overwrite it.
        try {
          await db.runTransaction(async (tx) => {
            const currentUser = await tx.get(userDoc.ref);
            const deliveryDoc = await tx.get(deliveryRef);
            if (!currentUser.exists) return;
            const currentData = currentUser.data();
            const currentReminders = Array.isArray(currentData.reminders) ? currentData.reminders : [];
            const currentReminder = currentReminders.find((item) =>
              item && String(item.id) === String(reminder.id) &&
              item.time === reminder.time &&
              !item.archived && item.status !== "completed" && !item.pushSent
            );
            const currentTokens = Array.isArray(currentData.fcmTokens) ? currentData.fcmTokens : [];
            if (!currentReminder || !currentTokens.includes(token)) return;
            if (!canClaimDelivery(deliveryDoc.exists ? deliveryDoc.data() : null, Date.now())) return;

            candidate = currentReminder;
            tx.set(deliveryRef, {
              uid: userDoc.id,
              reminderId: String(currentReminder.id),
              scheduledAt,
              tokenHash: deliveryId,
              status: "sending",
              leaseId,
              leaseUntil,
              updatedAt: Date.now()
            }, { merge: true });
          });
        } catch (error) {
          console.error("Push claim failed for user", userDoc.id, error.message);
          continue;
        }
        if (!candidate) continue;

        try {
          await messaging.send(Object.assign({}, buildReminderPush(candidate), { token }));
          await db.runTransaction(async (tx) => {
            const deliveryDoc = await tx.get(deliveryRef);
            if (!deliveryDoc.exists || deliveryDoc.data().leaseId !== leaseId) return;
            tx.set(deliveryRef, {
              status: "sent",
              sentAt: Date.now(),
              leaseUntil: 0,
              leaseId: admin.firestore.FieldValue.delete(),
              lastError: admin.firestore.FieldValue.delete(),
              updatedAt: Date.now()
            }, { merge: true });
          });
        } catch (error) {
          console.error("Push delivery failed for user", userDoc.id, error.message);
          if (isInvalidFcmTokenError(error)) {
            try {
              await userDoc.ref.update({
                fcmTokens: admin.firestore.FieldValue.arrayRemove(token)
              });
              await db.runTransaction(async (tx) => {
                const deliveryDoc = await tx.get(deliveryRef);
                if (!deliveryDoc.exists || deliveryDoc.data().leaseId !== leaseId) return;
                tx.set(deliveryRef, {
                  status: "invalid-token",
                  leaseUntil: 0,
                  leaseId: admin.firestore.FieldValue.delete(),
                  lastError: "invalid-fcm-token",
                  updatedAt: Date.now()
                }, { merge: true });
              });
            } catch (cleanupError) {
              console.error("Invalid FCM token cleanup failed for user", userDoc.id, cleanupError.message);
            }
            continue;
          }
          try {
            await db.runTransaction(async (tx) => {
              const deliveryDoc = await tx.get(deliveryRef);
              if (!deliveryDoc.exists || deliveryDoc.data().leaseId !== leaseId) return;
              tx.set(deliveryRef, {
                status: "pending",
                leaseUntil: 0,
                leaseId: admin.firestore.FieldValue.delete(),
                lastError: String(error.code || error.message || "send-failed").slice(0, 200),
                updatedAt: Date.now()
              }, { merge: true });
            });
          } catch (releaseError) {
            console.error("Push lease release failed for user", userDoc.id, releaseError.message);
          }
        }
      }
    }
  }
});

/**
 * ============================================================================
 * PAYMENT GATEWAY — Razorpay (chosen for UPI/card/netbanking support for
 * Indian users; swap provider here if you'd rather use Stripe/PayPal instead).
 * ============================================================================
 * SETUP YOU NEED TO DO — this code cannot function without your own keys:
 *   1. Create a Razorpay account: https://dashboard.razorpay.com/signup
 *   2. Get your Key ID + Key Secret from Settings -> API Keys.
 *   3. firebase functions:secrets:set RAZORPAY_KEY_ID
 *      firebase functions:secrets:set RAZORPAY_KEY_SECRET
 *   4. The createRazorpayOrder function returns the public Key ID to the
 *      signed-in client. The Key Secret stays server-side and is never sent
 *      to the browser.
 *   5. npm install razorpay --save   (inside functions/)
 *   6. firebase deploy --only functions
 * ============================================================================
 */
const RAZORPAY_KEY_ID = defineSecret("RAZORPAY_KEY_ID");
const RAZORPAY_KEY_SECRET = defineSecret("RAZORPAY_KEY_SECRET");
const PRO_PRICE_PAISE = 49900; // ₹499/year — change to whatever you're charging (amount is in paise)
const PAYMENT_ORDER_DAILY_LIMIT = 10;

async function checkPaymentOrderRateLimit(uid) {
  const ref = db.collection("payment_order_usage").doc(uid);
  const today = todayStr();
  await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const data = snapshot.exists ? snapshot.data() : null;
    if (!data || data.date !== today) {
      tx.set(ref, { date: today, count: 1 });
      return;
    }
    if (!Number.isSafeInteger(data.count) || data.count >= PAYMENT_ORDER_DAILY_LIMIT) {
      throw new HttpsError("resource-exhausted", "Daily payment order limit reached. Try again tomorrow.");
    }
    tx.update(ref, { count: data.count + 1 });
  });
}

exports.createRazorpayOrder = onCall(
  { secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET] },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required.");
    await checkPaymentOrderRateLimit(request.auth.uid);
    const Razorpay = require("razorpay");
    const instance = new Razorpay({ key_id: RAZORPAY_KEY_ID.value(), key_secret: RAZORPAY_KEY_SECRET.value() });
    // Razorpay receipts identify individual orders and must be unique.
    // A UID-only receipt prevented the same user from creating later renewal
    // orders, so use a compact timestamp plus cryptographically random suffix.
    const receipt = "pro_" + Date.now().toString(36) + "_" + crypto.randomBytes(12).toString("hex");
    const order = await instance.orders.create({
      amount: PRO_PRICE_PAISE,
      currency: "INR",
      receipt,
      notes: { uid: request.auth.uid }
    });
    return { orderId: order.id, amount: order.amount, currency: order.currency, keyId: RAZORPAY_KEY_ID.value() };
  }
);

exports.verifyRazorpayPayment = onCall(
  { secrets: [RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET] },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Login required.");
    const { orderId, paymentId, signature } = request.data || {};
    if (
      !isRazorpayOrderId(orderId) ||
      !isRazorpayPaymentId(paymentId) ||
      !isValidRazorpaySignature(signature)
    ) {
      throw new HttpsError("invalid-argument", "Invalid payment details.");
    }

    const expected = crypto.createHmac("sha256", RAZORPAY_KEY_SECRET.value())
      .update(orderId + "|" + paymentId)
      .digest();
    const supplied = Buffer.from(signature, "hex");
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(expected, supplied)) {
      throw new HttpsError("permission-denied", "Payment signature mismatch — cannot verify.");
    }

    // A valid signature alone is not enough: confirm this order belongs to the
    // signed-in user and that Razorpay reports the expected amount as captured.
    const Razorpay = require("razorpay");
    const instance = new Razorpay({
      key_id: RAZORPAY_KEY_ID.value(),
      key_secret: RAZORPAY_KEY_SECRET.value()
    });
    let order;
    let payment;
    try {
      [order, payment] = await Promise.all([
        instance.orders.fetch(orderId),
        instance.payments.fetch(paymentId)
      ]);
    } catch (_error) {
      throw new HttpsError("failed-precondition", "Could not confirm this payment with Razorpay.");
    }

    if (
      order.id !== orderId ||
      !order.notes ||
      order.notes.uid !== request.auth.uid ||
      order.amount !== PRO_PRICE_PAISE ||
      order.currency !== "INR" ||
      payment.id !== paymentId ||
      payment.order_id !== orderId ||
      payment.amount !== PRO_PRICE_PAISE ||
      payment.currency !== "INR" ||
      payment.status !== "captured"
    ) {
      throw new HttpsError("failed-precondition", "Payment is not a captured Pro purchase for this account.");
    }

    const uid = request.auth.uid;
    const userRef = db.collection("users").doc(uid);
    const processedRef = db.collection("processed_payments").doc(paymentId);
    const paymentRef = userRef.collection("payments").doc(paymentId);
    const now = new Date();
    const transactionResult = await db.runTransaction(async (tx) => {
      const processedDoc = await tx.get(processedRef);
      if (processedDoc.exists) {
        const previous = processedDoc.data();
        if (previous.uid === uid && previous.orderId === orderId) {
          return { success: true, proExpiresAt: previous.proExpiresAt, alreadyProcessed: true };
        }
        throw new HttpsError("already-exists", "This payment has already been applied.");
      }

      const userDoc = await tx.get(userRef);
      if (!userDoc.exists) throw new HttpsError("not-found", "User profile not found.");

      const existingExpiry = Date.parse(userDoc.data().proExpiresAt || "");
      const expiryBase = Number.isFinite(existingExpiry) && existingExpiry > now.getTime()
        ? new Date(existingExpiry)
        : now;
      expiryBase.setFullYear(expiryBase.getFullYear() + 1);
      const proExpiresAt = expiryBase.toISOString();
      const createdAt = now.toISOString();

      tx.update(userRef, { isProUser: true, proExpiresAt });
      tx.create(processedRef, {
        uid, orderId, paymentId, amount: PRO_PRICE_PAISE, currency: "INR",
        status: "success", proExpiresAt, createdAt
      });
      tx.create(paymentRef, {
        orderId, paymentId, amount: PRO_PRICE_PAISE, currency: "INR",
        status: "success", createdAt
      });
      return { success: true, proExpiresAt, alreadyProcessed: false };
    });

    return { success: true, proExpiresAt: transactionResult.proExpiresAt };
  }
);

/**
 * ============================================================================
 * REFERRAL SYSTEM — credits both sides of a referral. Runs server-side (not
 * client Firestore writes) because a referrer's document belongs to a
 * DIFFERENT uid than the caller, and firestore.rules correctly forbids one
 * user writing another user's document directly — this function uses the
 * Admin SDK to do it safely, after validating the code really exists.
 * ============================================================================
 */
exports.applyReferral = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Login required.");
  if (typeof request.data?.referralCode !== "string") {
    throw new HttpsError("invalid-argument", "Missing referral code.");
  }
  const referralCode = request.data.referralCode.trim().toUpperCase();
  if (!referralCode || referralCode.length > 32) {
    throw new HttpsError("invalid-argument", "Invalid referral code.");
  }

  const newUserRef = db.collection("users").doc(request.auth.uid);

  // Legacy IDs have a limited random space. Refuse ambiguous codes rather
  // than crediting whichever duplicate Firestore happens to return first.
  const matches = await db.collection("public_profiles").where("uniqueId", "==", referralCode).limit(2).get();
  if (matches.empty) throw new HttpsError("not-found", "Referral code not found.");
  if (matches.size > 1) {
    throw new HttpsError("failed-precondition", "This referral code is not unique. Ask the referrer to refresh their code.");
  }
  const referrerUid = matches.docs[0].id;
  if (referrerUid === request.auth.uid) throw new HttpsError("invalid-argument", "You can't refer yourself.");

  const REFERRER_BONUS = 50;
  const NEW_USER_BONUS = 20;

  await db.runTransaction(async (tx) => {
    const claimRef = db.collection('referral_claims').doc(request.auth.uid);
    const claim = await tx.get(claimRef);
    if (claim.exists) throw new HttpsError('already-exists', 'Referral already applied to this account.');
    const newUserDoc = await tx.get(newUserRef);
    if (!newUserDoc.exists) throw new HttpsError("not-found", "User profile not found.");
    if (newUserDoc.data().referredBy) {
      throw new HttpsError("already-exists", "Referral already applied to this account.");
    }
    const referrerRef = db.collection("users").doc(referrerUid);
    const referrerDoc = await tx.get(referrerRef);
    if (!referrerDoc.exists) throw new HttpsError('not-found', 'Referrer profile not found.');
    const referrerCoins = referrerDoc.data().coinBalance ?? 0;
    const newUserCoins = newUserDoc.data().coinBalance ?? 0;
    if (!Number.isSafeInteger(referrerCoins) || referrerCoins < 0 ||
        !Number.isSafeInteger(newUserCoins) || newUserCoins < 0 ||
        !Number.isSafeInteger(referrerCoins + REFERRER_BONUS) ||
        !Number.isSafeInteger(newUserCoins + NEW_USER_BONUS)) {
      throw new HttpsError('failed-precondition', 'Invalid coin balance. Contact support.');
    }
    tx.create(claimRef, { referrerUid, createdAt: admin.firestore.FieldValue.serverTimestamp() });
    tx.update(referrerRef, {
      coinBalance: referrerCoins + REFERRER_BONUS,
      referralCount: admin.firestore.FieldValue.increment(1)
    });
    tx.update(newUserRef, {
      coinBalance: newUserCoins + NEW_USER_BONUS,
      referredBy: referrerUid
    });
  });

  return { success: true, bonusEarned: NEW_USER_BONUS };
});
