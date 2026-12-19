const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isRazorpayOrderId,
  isRazorpayPaymentId,
  isValidRazorpaySignature,
} = require("./payment-security");

test("accepts correctly shaped Razorpay order and payment IDs", () => {
  assert.equal(isRazorpayOrderId("order_9A33XWu170gUtm"), true);
  assert.equal(isRazorpayPaymentId("pay_29QQoUBi66xm2f"), true);
});

test("rejects malformed, wrong-prefix and oversized Razorpay IDs", () => {
  assert.equal(isRazorpayOrderId("pay_29QQoUBi66xm2f"), false);
  assert.equal(isRazorpayOrderId("order_"), false);
  assert.equal(isRazorpayOrderId("order_" + "a".repeat(130)), false);
  assert.equal(isRazorpayPaymentId("payment_123"), false);
  assert.equal(isRazorpayPaymentId("pay_"), false);
});

test("accepts only a complete 32-byte hexadecimal payment signature", () => {
  const signature = "a".repeat(64);
  assert.equal(isValidRazorpaySignature(signature), true);
  assert.equal(isValidRazorpaySignature(signature.toUpperCase()), true);
  assert.equal(isValidRazorpaySignature(signature + "z"), false);
  assert.equal(isValidRazorpaySignature(signature.slice(0, 63)), false);
  assert.equal(isValidRazorpaySignature("g" + signature.slice(1)), false);
  assert.equal(isValidRazorpaySignature(null), false);
});
