"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(require("node:path").join(__dirname, "..", p), "utf8");

test("referral claims are server-only and client does not double credit", () => {
  const server = read("functions/index.js");
  const client = read("js/09-new-features/16-referral.js");
  assert.match(server, /collection\('referral_claims'\)/);
  assert.match(server, /tx\.create\(claimRef/);
  assert.doesNotMatch(client, /earnCoins\(result\.data\.bonusEarned\)/);
});

test("backup restore uses an allowlist and does not export the legacy AI key", () => {
  const s = read("js/06-lifestyle/02-settings-core.js");
  const keys = s.slice(s.indexOf("const BACKUP_KEYS"), s.indexOf("function exportAllData"));
  assert.doesNotMatch(keys, /geminiKey/);
  assert.match(s, /BACKUP_KEYS\.filter/);
  assert.doesNotMatch(s, /Object\.entries\(backup\)/);
});

test("family and wallet actions do not interpolate untrusted IDs into handlers", () => {
  assert.doesNotMatch(read("js/08-khata-family/03-family-profile.js"), /onclick="removeFamilyMember\('/);
  assert.doesNotMatch(read("js/09-new-features/02-family-wallet.js"), /onclick="deleteWalletEntry\('/);
});

test("AI usage has a shared daily budget", () => {
  const s = read("functions/index.js");
  assert.match(s, /GLOBAL_DAILY_LIMIT/);
  assert.match(s, /tx\.set\(globalRef/);
});
