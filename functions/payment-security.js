function isRazorpayOrderId(value) {
  return typeof value === "string" && value.length <= 128 && /^order_[A-Za-z0-9]+$/.test(value);
}

function isRazorpayPaymentId(value) {
  return typeof value === "string" && value.length <= 128 && /^pay_[A-Za-z0-9]+$/.test(value);
}

function isValidRazorpaySignature(value) {
  // Buffer.from(hex) accepts a valid prefix and silently ignores malformed
  // trailing characters. Validate the entire HMAC before decoding it.
  return typeof value === "string" && /^[a-fA-F0-9]{64}$/.test(value);
}

module.exports = {
  isRazorpayOrderId,
  isRazorpayPaymentId,
  isValidRazorpaySignature,
};
