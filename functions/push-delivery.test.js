"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  CLAIM_LEASE_MS,
  deliveryDocumentId,
  canClaimDelivery,
  isInvalidFcmTokenError,
  buildReminderPush,
} = require("./push-delivery");

test("delivery claims are deterministic and isolated per reminder, schedule, and device", () => {
  const first = deliveryDocumentId("reminder-1", 1_800_000_000_000, "token-a");
  assert.equal(first, deliveryDocumentId("reminder-1", 1_800_000_000_000, "token-a"));
  assert.notEqual(first, deliveryDocumentId("reminder-1", 1_800_000_000_000, "token-b"));
  assert.notEqual(first, deliveryDocumentId("reminder-1", 1_800_000_000_001, "token-a"));
  assert.match(first, /^[a-f0-9]{64}$/);
});

test("delivery lease blocks overlapping sends and permits retry after expiry", () => {
  const now = 1_800_000_000_000;
  assert.equal(CLAIM_LEASE_MS, 5 * 60 * 1000);
  assert.equal(canClaimDelivery(null, now), true);
  assert.equal(canClaimDelivery({ status: "sending", leaseUntil: now + 1 }, now), false);
  assert.equal(canClaimDelivery({ status: "pending", leaseUntil: now }, now), true);
  assert.equal(canClaimDelivery({ status: "pending", leaseUntil: now - 1 }, now), true);
  assert.equal(canClaimDelivery({ status: "sent", leaseUntil: 0 }, now), false);
  assert.equal(canClaimDelivery({ status: "invalid-token", leaseUntil: 0 }, now), false);
});

test("only FCM's permanent token errors are classified as invalid tokens", () => {
  assert.equal(isInvalidFcmTokenError({ code: "messaging/registration-token-not-registered" }), true);
  assert.equal(isInvalidFcmTokenError({ code: "messaging/invalid-registration-token" }), true);
  assert.equal(isInvalidFcmTokenError({ code: "messaging/internal-error" }), false);
  assert.equal(isInvalidFcmTokenError(new Error("network timeout")), false);
  assert.equal(isInvalidFcmTokenError(null), false);
});

test("reminder push payload uses a stable data ID and bounds notification text", () => {
  const payload = buildReminderPush({ id: 7, task: "Pay bill", notes: "x".repeat(200) });
  assert.equal(payload.notification.title, "⏰ Pay bill");
  assert.equal(payload.notification.body.length, 150);
  assert.deepEqual(payload.data, { reminderId: "7" });
});
