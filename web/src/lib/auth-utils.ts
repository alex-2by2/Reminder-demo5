export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function passwordStrengthScore(password: string) {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;
  return score;
}

export function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
}

export function needsTermsAcceptance(storedVersion: unknown, currentVersion: string) {
  return typeof storedVersion !== "string" || storedVersion !== currentVersion;
}
