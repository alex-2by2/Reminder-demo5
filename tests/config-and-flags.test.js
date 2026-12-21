"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// js/00-config.js is a self-contained IIFE that only touches window and
// localStorage — no DOM, no Firebase — so it can be run in full.
function loadConfigModule(initialStore = {}) {
  const store = Object.assign({}, initialStore);
  const localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  const context = { window: {}, localStorage, JSON, Object, console };
  vm.createContext(context);
  const source = fs.readFileSync(path.join(__dirname, "..", "js", "00-foundation", "01-config.js"), "utf8");
  vm.runInContext(source, context);
  return { window: context.window, store };
}

test("Features default to enabled and loading the module changes no behavior by itself", () => {
  const { window } = loadConfigModule();
  assert.strictEqual(window.Features.isEnabled("swipeToComplete"), true);
  assert.strictEqual(window.Features.isEnabled("aiPrioritySuggestion"), true);
  assert.strictEqual(window.Features.isEnabled("nonExistentFlag"), false);
});

test("Features.set persists across a reload (new sandbox reading the same store)", () => {
  const { window, store } = loadConfigModule();
  window.Features.set("swipeToComplete", false);
  assert.strictEqual(window.Features.isEnabled("swipeToComplete"), false);
  const reloaded = loadConfigModule(store);
  assert.strictEqual(reloaded.window.Features.isEnabled("swipeToComplete"), false);
  assert.strictEqual(reloaded.window.Features.isEnabled("leaderboard"), true);
});

test("STORAGE_KEYS and APP_CONFIG are frozen", () => {
  const { window } = loadConfigModule();
  assert.throws(() => {
    "use strict";
    window.STORAGE_KEYS.REMINDERS = "hacked";
  }, TypeError);
  assert.strictEqual(window.STORAGE_KEYS.REMINDERS, "reminders");
  assert.strictEqual(Object.isFrozen(window.APP_CONFIG), true);
});

test("PWA release version stays aligned with its package and service worker", () => {
  const appVersion = loadConfigModule().window.APP_VERSION;
  const rootPackage = require("../package.json");
  const functionsPackage = require("../functions/package.json");
  const backendPackage = require("../backend/package.json");
  const serviceWorker = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");

  assert.equal(appVersion, "1.0.0");
  assert.equal(rootPackage.version, appVersion);
  assert.equal(functionsPackage.version, appVersion);
  assert.match(backendPackage.version, /^\d+\.\d+\.\d+$/);
  assert.ok(serviceWorker.includes(`const CACHE_VERSION = 'v${appVersion}';`));
});

test("config falls back to globalThis when window is unavailable", () => {
  const store = {};
  const localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  const context = { localStorage, JSON, Object, console, globalThis: {} };
  vm.createContext(context);
  const source = fs.readFileSync(path.join(__dirname, "..", "js", "00-foundation", "01-config.js"), "utf8");
  assert.doesNotThrow(() => vm.runInContext(source, context));
  assert.strictEqual(context.globalThis.Features.isEnabled("swipeToComplete"), true);
  assert.strictEqual(context.globalThis.STORAGE_KEYS.REMINDERS, "reminders");
});

test("bootstrap tolerates a missing Firebase SDK without crashing", () => {
  const store = {};
  const localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  const document = {
    getElementById() { return null; },
    querySelectorAll() { return []; },
    body: { classList: { add() {}, remove() {}, toggle() {} } },
    addEventListener() {},
  };
  const context = {
    localStorage, document, console, JSON, Object, Array, Math, Date, Number,
    String, Boolean, parseInt, isNaN, setTimeout, clearTimeout, setInterval,
    clearInterval, navigator: { serviceWorker: null },
    location: { href: "https://example.com" }, globalThis: {},
  };
  vm.createContext(context);
  const source = fs.readFileSync(path.join(__dirname, "..", "js", "01-core", "01-bootstrap.js"), "utf8");
  assert.doesNotThrow(() => vm.runInContext(source, context));
  assert.strictEqual(context.globalThis.safeStorage("missing", "fallback"), "fallback");
});

test("feature flags ignore undeclared and prototype-sensitive names", () => {
  const { window } = loadConfigModule();
  window.Features.set("__proto__", true);
  window.Features.set("constructor", true);
  assert.strictEqual(window.Features.isEnabled("__proto__"), false);
  assert.strictEqual(window.Features.isEnabled("constructor"), false);
  assert.strictEqual(window.Features.isEnabled("swipeToComplete"), true);
});
