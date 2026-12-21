import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from "firebase/firestore";

const rules = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-easy-life-tools-security",
    firestore: { rules },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  await testEnv.cleanup();
});

function user(uid, email = uid + "@example.com", verified = true) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: verified,
  }).firestore();
}

test("private user documents are owner-only and client cannot grant Pro", async () => {
  const alice = user("alice");
  const bob = user("bob");

  await assertSucceeds(setDoc(doc(alice, "users/alice"), { userName: "Alice" }));
  await assertSucceeds(getDoc(doc(alice, "users/alice")));
  await assertSucceeds(updateDoc(doc(alice, "users/alice"), {
    termsVersion: "2026-12-21",
    termsAcceptedAt: "2026-12-21T10:00:00.000Z",
  }));
  await assertFails(updateDoc(doc(alice, "users/alice"), {
    termsVersion: "2026-12-21",
    isProUser: true,
  }));
  await assertFails(getDoc(doc(bob, "users/alice")));
  await assertFails(setDoc(doc(alice, "users/alice"), {
    userName: "Alice",
    isProUser: true,
  }));
  await assertFails(updateDoc(doc(alice, "users/alice"), { proExpiresAt: "2099-01-01" }));
  await assertSucceeds(updateDoc(doc(alice, "users/alice"), { uniqueId: "ELT-ALICE" }));
  await assertFails(updateDoc(doc(alice, "users/alice"), { uniqueId: "ELT-IMPERSONATED" }));
  await assertFails(setDoc(doc(bob, "users/alice"), { userName: "Attacker" }));
});

test("public profiles expose only the explicit public allowlist", async () => {
  const alice = user("alice");
  const bob = user("bob");
  const anonymous = testEnv.unauthenticatedContext().firestore();

  await assertSucceeds(setDoc(doc(alice, "public_profiles/alice"), {
    userName: "Alice",
    habitXP_tasks: 12,
    uniqueId: "ELT-ALICE",
  }));
  await assertSucceeds(getDoc(doc(bob, "public_profiles/alice")));
  await assertFails(setDoc(doc(alice, "public_profiles/alice"), {
    userName: "Alice",
    habitXP_tasks: 12,
    uniqueId: "ELT-ALICE",
    email: "alice@example.com",
  }));
  await assertFails(updateDoc(doc(alice, "public_profiles/alice"), {
    privateNotes: "must never be public",
  }));
  await assertFails(setDoc(doc(bob, "public_profiles/alice"), {
    userName: "Changed by another user",
    habitXP_tasks: 999,
    uniqueId: "ELT-ALICE",
  }));
  await assertFails(updateDoc(doc(alice, "public_profiles/alice"), {
    uniqueId: "ELT-IMPERSONATED",
  }));
  await assertSucceeds(setDoc(doc(alice, "public_profiles/alice-backfill"), {
    userName: "Alice", habitXP_tasks: 0, uniqueId: null,
  }));
  await assertSucceeds(updateDoc(doc(alice, "public_profiles/alice-backfill"), {
    uniqueId: "ELT-BACKFILL",
  }));
  await assertFails(getDoc(doc(anonymous, "public_profiles/alice")));
});

test("shared tasks require the recipient's verified email", async () => {
  const sender = user("sender");
  const verifiedRecipient = user("recipient", "recipient@example.com", true);
  const unverifiedRecipient = user("recipient-unverified", "recipient@example.com", false);
  const otherUser = user("other");

  await assertSucceeds(setDoc(doc(sender, "shared_tasks/task-1"), {
    fromUid: "sender",
    fromName: "Sender",
    toEmail: "recipient@example.com",
    task: "Shared task",
    notes: "Task notes",
    time: "2026-12-21T09:00",
    priority: "medium",
    category: { name: "Task", icon: "📝" },
    sharedAt: "2026-12-21T08:00:00.000Z",
    status: "pending",
  }));
  await assertSucceeds(setDoc(doc(sender, "shared_tasks/grocery-1"), {
    fromUid: "sender",
    fromName: "Sender",
    toEmail: "recipient@example.com",
    task: "🛒 Grocery List: Weekly",
    notes: JSON.stringify([{ name: "Milk", qty: 2 }]),
    itemType: "grocery",
    listName: "Weekly",
    time: "2026-12-21T08:00:00.000Z",
    priority: "medium",
    sharedAt: "2026-12-21T08:00:00.000Z",
    status: "pending",
  }));
  await assertFails(setDoc(doc(sender, "shared_tasks/extra-field"), {
    fromUid: "sender", fromName: "Sender", toEmail: "recipient@example.com",
    task: "Shared task", notes: "", time: "2026-12-21T09:00",
    priority: "medium", sharedAt: "2026-12-21T08:00:00.000Z", status: "pending",
    privateData: "must not be shared implicitly",
  }));
  await assertFails(setDoc(doc(sender, "shared_tasks/invalid-time"), {
    fromUid: "sender", fromName: "Sender", toEmail: "recipient@example.com",
    task: "Shared task", notes: "", time: "",
    priority: "medium", sharedAt: "2026-12-21T08:00:00.000Z", status: "pending",
  }));
  await assertSucceeds(getDoc(doc(verifiedRecipient, "shared_tasks/task-1")));
  await assertFails(getDoc(doc(unverifiedRecipient, "shared_tasks/task-1")));
  await assertFails(getDoc(doc(otherUser, "shared_tasks/task-1")));
  await assertSucceeds(updateDoc(doc(verifiedRecipient, "shared_tasks/task-1"), { status: "accepted" }));
  await assertFails(updateDoc(doc(verifiedRecipient, "shared_tasks/grocery-1"), { status: "declined" }));
  await assertFails(updateDoc(doc(sender, "shared_tasks/grocery-1"), { status: "accepted" }));
});

test("shared workspace and wallet invite IDs accept legacy and hardened formats only", async () => {
  const owner = user("invite-owner");
  await assertSucceeds(setDoc(doc(owner, "workspaces/ABC234"), {
    name: "Invite workspace", ownerUid: "invite-owner", members: ["invite-owner@example.com"],
    tasks: [], createdAt: "2026-12-21T00:00:00.000Z",
  }));
  await assertSucceeds(setDoc(doc(owner, "workspaces/ABC234DEF567"), {
    name: "Legacy invite workspace", ownerUid: "invite-owner", members: ["invite-owner@example.com"],
    tasks: [], createdAt: "2026-12-21T00:00:00.000Z",
  }));
  await assertFails(setDoc(doc(owner, "workspaces/bad-code!"), {
    name: "Invalid", ownerUid: "invite-owner", members: ["invite-owner@example.com"],
    tasks: [], createdAt: "2026-12-21T00:00:00.000Z",
  }));
  await assertFails(setDoc(doc(owner, "workspaces/EXTRA1"), {
    name: "Hidden payload", ownerUid: "invite-owner", members: ["invite-owner@example.com"],
    tasks: [], createdAt: "2026-12-21T00:00:00.000Z", privateNotes: "not public",
  }));
  await assertSucceeds(setDoc(doc(owner, "family_wallets/ABC234"), {
    name: "Invite wallet", ownerUid: "invite-owner", members: ["invite-owner@example.com"],
    memberNames: { "invite-owner@example.com": "Owner" }, entries: [],
    createdAt: "2026-12-21T00:00:00.000Z",
  }));
  await assertFails(setDoc(doc(owner, "family_wallets/bad-code!"), {
    name: "Invalid", ownerUid: "invite-owner", members: ["invite-owner@example.com"],
    memberNames: { "invite-owner@example.com": "Owner" }, entries: [],
    createdAt: "2026-12-21T00:00:00.000Z",
  }));
  await assertFails(setDoc(doc(owner, "family_wallets/EXTRA1"), {
    name: "Hidden payload", ownerUid: "invite-owner", members: ["invite-owner@example.com"],
    memberNames: { "invite-owner@example.com": "Owner" }, entries: [],
    createdAt: "2026-12-21T00:00:00.000Z", privateNotes: "not public",
  }));
  const unverified = user("invite-unverified", "invite-unverified@example.com", false);
  await assertFails(getDoc(doc(unverified, "workspaces/ABC234")));
  await assertFails(getDoc(doc(unverified, "family_wallets/ABC234")));
});

test("shared workspace and wallet membership is capped at 100 accounts", async () => {
  const members = [
    "cap-owner@example.com",
    ...Array.from({ length: 99 }, (_, index) => "member" + index + "@example.com"),
  ];
  const memberNames = Object.fromEntries(members.map((email) => [email, email.split("@")[0]]));
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "workspaces/CAP234"), {
      name: "Full workspace", ownerUid: "cap-owner", members, tasks: [],
      createdAt: "2026-12-21T00:00:00.000Z",
    });
    await setDoc(doc(db, "family_wallets/WAL234"), {
      name: "Full wallet", ownerUid: "cap-owner", members, memberNames, entries: [],
      createdAt: "2026-12-21T00:00:00.000Z",
    });
  });

  const newMember = user("new-member", "new-member@example.com");
  await assertFails(updateDoc(doc(newMember, "workspaces/CAP234"), {
    members: [...members, "new-member@example.com"],
  }));
  await assertFails(updateDoc(doc(newMember, "family_wallets/WAL234"), {
    members: [...members, "new-member@example.com"],
    memberNames: { ...memberNames, "new-member@example.com": "New Member" },
  }));
});

test("workspace tasks require verified membership and matching creator UID", async () => {
  const owner = user("owner");
  const member = user("member");
  const outsider = user("outsider");

  await assertSucceeds(setDoc(doc(owner, "workspaces/ABC234"), {
    name: "Team workspace", ownerUid: "owner", members: ["owner@example.com"],
    tasks: [], createdAt: "2026-12-21T00:00:00.000Z",
  }));
  await assertFails(updateDoc(doc(member, "workspaces/ABC234"), {
    members: ["member@example.com"],
  }));
  await assertSucceeds(updateDoc(doc(member, "workspaces/ABC234"), {
    members: ["owner@example.com", "member@example.com"],
  }));
  const task = {
    id: "task-1", text: "Member task", done: false,
    addedBy: "Member", addedByUid: "member",
  };
  const taskRef = doc(member, "workspaces/ABC234/tasks/task-1");
  await assertSucceeds(setDoc(taskRef, task));
  await assertFails(setDoc(doc(member, "workspaces/ABC234/tasks/forged"), {
    ...task, id: "forged", addedByUid: "owner",
  }));
  await assertFails(setDoc(doc(member, "workspaces/ABC234/tasks/extra"), {
    ...task, id: "extra", isPro: true,
  }));
  await assertFails(setDoc(doc(member, "workspaces/ABC234/tasks/oversized"), {
    ...task, id: "oversized", text: "x".repeat(501),
  }));
  await assertFails(updateDoc(taskRef, { addedByUid: "owner" }));
  await assertFails(updateDoc(taskRef, { done: "yes" }));
  await assertSucceeds(updateDoc(taskRef, { done: true }));
  await assertFails(setDoc(doc(outsider, "workspaces/ABC234/tasks/outsider"), {
    ...task, id: "outsider", addedByUid: "outsider",
  }));
});

test("family wallet entries require verified membership and matching payer UID", async () => {
  const owner = user("wallet-owner");
  const member = user("wallet-member");
  const outsider = user("wallet-outsider");

  await assertSucceeds(setDoc(doc(owner, "family_wallets/DEF567"), {
    name: "Shared wallet", ownerUid: "wallet-owner",
    members: ["wallet-owner@example.com"],
    memberNames: { "wallet-owner@example.com": "Owner" },
    entries: [], createdAt: "2026-12-21T00:00:00.000Z",
  }));
  await assertFails(updateDoc(doc(member, "family_wallets/DEF567"), {
    members: ["wallet-member@example.com"],
    memberNames: { "wallet-member@example.com": "Member" },
  }));
  await assertFails(updateDoc(doc(member, "family_wallets/DEF567"), {
    members: ["wallet-owner@example.com", "wallet-member@example.com"],
    memberNames: {
      "wallet-owner@example.com": "Impersonated owner",
      "wallet-member@example.com": "Member",
    },
  }));
  await assertSucceeds(updateDoc(doc(member, "family_wallets/DEF567"), {
    members: ["wallet-owner@example.com", "wallet-member@example.com"],
    memberNames: {
      "wallet-owner@example.com": "Owner",
      "wallet-member@example.com": "Member",
    },
  }));
  const validEntry = {
    id: "entry-1",
    desc: "Groceries",
    amount: 25,
    paidBy: "wallet-member@example.com",
    paidByUid: "wallet-member",
    date: "2026-12-21",
    splitAmong: ["wallet-owner@example.com", "wallet-member@example.com"],
  };
  const entryRef = doc(member, "family_wallets/DEF567/entries/entry-1");
  await assertSucceeds(setDoc(entryRef, validEntry));
  await assertFails(setDoc(doc(member, "family_wallets/DEF567/entries/negative"), {
    ...validEntry, id: "negative", amount: -25,
  }));
  await assertFails(setDoc(doc(member, "family_wallets/DEF567/entries/zero"), {
    ...validEntry, id: "zero", amount: 0,
  }));
  await assertFails(setDoc(doc(member, "family_wallets/DEF567/entries/forged"), {
    ...validEntry, id: "forged", paidBy: "wallet-owner@example.com", paidByUid: "wallet-owner",
  }));
  await assertFails(setDoc(doc(member, "family_wallets/DEF567/entries/invalid-split"), {
    ...validEntry, id: "invalid-split", splitAmong: ["outsider@example.com"],
  }));
  await assertFails(setDoc(doc(member, "family_wallets/DEF567/entries/extra-field"), {
    ...validEntry, id: "extra-field", isPro: true,
  }));
  await assertFails(updateDoc(entryRef, { amount: -500 }));
  await assertSucceeds(deleteDoc(entryRef));
  await assertFails(setDoc(doc(outsider, "family_wallets/DEF567/entries/outsider"), {
    ...validEntry, id: "outsider", paidBy: "wallet-outsider@example.com", paidByUid: "wallet-outsider",
  }));
});


test("crash reports are bounded, owner-attributed, and unreadable", async () => {
  const alice = user("alice");
  const bob = user("bob");
  const report = {
    message: "TypeError",
    stack: "at renderApp",
    source: "error",
    url: "/app",
    userAgent: "test browser",
    appVersion: "1.0.0",
    uid: "alice",
    ts: "2026-12-21T00:00:00.000Z",
  };
  const reportRef = doc(alice, "crash_reports/report-1");
  await assertSucceeds(setDoc(reportRef, report));
  await assertFails(setDoc(doc(alice, "crash_reports/extra"), {
    ...report, uid: "extra", privateData: "must not be stored",
  }));
  await assertFails(setDoc(doc(alice, "crash_reports/oversized"), {
    ...report, message: "x".repeat(501),
  }));
  await assertFails(setDoc(doc(alice, "crash_reports/invalid-source"), {
    ...report, source: "custom",
  }));
  await assertFails(setDoc(doc(bob, "crash_reports/forged"), report));
  await assertFails(getDoc(reportRef));
  await assertFails(getDoc(doc(bob, "crash_reports/report-1")));
});

test("payment controls and unlisted collections remain server-only", async () => {
  const alice = user("alice");
  await assertFails(setDoc(doc(alice, "payment_order_usage/alice"), { date: "2099-01-01", count: 0 }));
  await assertFails(setDoc(doc(alice, "processed_payments/fake-payment"), { uid: "alice", status: "success" }));
  await assertFails(setDoc(doc(alice, "unexpected/private"), { value: "no access" }));
});

test("Owner activity audit records are inaccessible to client Firestore SDKs", async () => {
  const alice = user("alice");
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "owner_activity/activity-1"), {
      ownerId: "configured-owner",
      action: "user_disable_attempted",
      targetUid: "alice",
      createdAt: "2026-12-21T10:00:00.000Z",
    });
  });
  await assertFails(getDoc(doc(alice, "owner_activity/activity-1")));
  await assertFails(setDoc(doc(alice, "owner_activity/fake"), {
    ownerId: "alice",
    action: "user_disable_attempted",
    targetUid: "bob",
    createdAt: "2026-12-21T10:00:00.000Z",
  }));
});

test("referral attribution and counts are server-owned", async () => {
  const alice = user("alice");
  const profile = doc(alice, "users/alice");
  await assertFails(setDoc(profile, { userName: "Alice", referredBy: "bob" }));
  await assertFails(setDoc(profile, { userName: "Alice", referralCount: 50 }));
  await assertSucceeds(setDoc(profile, { userName: "Alice" }));
  await assertFails(updateDoc(profile, { referredBy: "bob" }));
  await assertFails(updateDoc(profile, { referralCount: 50 }));
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), "users/alice"), {
      referredBy: "bob", referralCount: 1,
    });
  });
  await assertFails(updateDoc(profile, { referredBy: "charlie" }));
  await assertFails(updateDoc(profile, { referralCount: 0 }));
  await assertSucceeds(updateDoc(profile, { userName: "Alice Updated" }));
});

test("public profiles reject negative XP and oversized display names", async () => {
  const alice = user("alice");
  await assertFails(setDoc(doc(alice, "public_profiles/negative-xp"), {
    userName: "Alice", habitXP_tasks: -1, uniqueId: "ELT-ALICE",
  }));
  await assertFails(setDoc(doc(alice, "public_profiles/oversized-name"), {
    userName: "A".repeat(65), habitXP_tasks: 0, uniqueId: "ELT-ALICE",
  }));
  await assertSucceeds(setDoc(doc(alice, "public_profiles/valid-boundary"), {
    userName: "A".repeat(64), habitXP_tasks: 0, uniqueId: "ELT-ALICE",
  }));
  await assertFails(updateDoc(doc(alice, "public_profiles/valid-boundary"), {
    habitXP_tasks: -5,
  }));
});
