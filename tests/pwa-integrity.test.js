const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const serviceWorker = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const hosting = JSON.parse(fs.readFileSync(path.join(root, "firebase.json"), "utf8"));

test("the production app remains installable as a standalone PWA", () => {
  assert.equal(manifest.name, "Easy Life Tools");
  assert.ok(["standalone", "fullscreen", "minimal-ui"].includes(manifest.display));
  assert.ok(manifest.start_url);
  assert.ok(manifest.scope);
  assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192"));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512"));
  assert.match(html, /rel=["']manifest["']/i);
  assert.match(html, /serviceWorker\.register/);
});

test("the production service worker keeps offline and notification capabilities", () => {
  for (const event of ["install", "activate", "fetch", "sync", "notificationclick"]) {
    assert.match(serviceWorker, new RegExp("addEventListener\\(['\"]" + event + "['\"]"));
  }
  assert.match(html, /sw\.js/);
});

test("hosting does not cache the service worker indefinitely", () => {
  const headers = hosting.hosting.headers || [];
  const serviceWorkerHeaders = headers.find((entry) => entry.source === "/sw.js");
  assert.ok(serviceWorkerHeaders, "a dedicated service-worker header rule is required");
  assert.ok(serviceWorkerHeaders.headers.some((header) =>
    header.key.toLowerCase() === "cache-control" && /no-cache/i.test(header.value)
  ));
});


test("the production app does not contain duplicate HTML IDs", () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
  const seen = new Set();
  const duplicates = new Set();

  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }

  assert.deepEqual([...duplicates], [], "duplicate IDs can make DOM updates target the wrong component");
});

test("both user greeting locations share one update class", () => {
  assert.equal((html.match(/class=["'][^"']*\buser-display-name\b[^"']*["']/g) || []).length, 2);
});

test("mobile navigation reserves the device safe area without shrinking its usable controls", () => {
  const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(styles, /height: calc\(var\(--elt-nav-height\) \+ env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(styles, /padding-bottom: env\(safe-area-inset-bottom, 0px\)/);
});

test("short landscape viewports hide off-screen speed-dial actions when the install banner is visible", () => {
  const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(styles, /@media \(max-height: 620px\) and \(max-width: 600px\)[\s\S]*#fabItemVoice,[\s\S]*#fabItemRecommend,[\s\S]*#fabItemSearch \{ display: none; \}/);
  assert.match(styles, /body\.pwa-banner-visible #fabItemChat[\s\S]*bottom: calc\(var\(--elt-nav-height\)/);
  assert.match(styles, /@media \(max-height: 400px\) and \(max-width: 600px\)[\s\S]*#fabItemChat[\s\S]*bottom: calc\(var\(--elt-nav-height\) \+ var\(--elt-install-height\) \+ 98px/);
});

test("compact landscape Chat action stays separated from the floating action button", () => {
  const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const compactRules = styles.match(/@media \(max-height: 620px\) and \(max-width: 600px\)[\s\S]*?\n}/)?.[0] || "";
  assert.match(compactRules, /#fabItemVoice,[\s\S]*#fabItemRecommend,[\s\S]*#fabItemSearch \{ display: none; \}/);
  assert.match(compactRules, /#fabItemChat[\s\S]*bottom: calc\(var\(--elt-nav-height\) \+ var\(--elt-install-height\) \+ 98px/);
});

test("bundled PWA cache version changes when any deployed app-shell asset changes", () => {
  const build = fs.readFileSync(path.join(root, "build.js"), "utf8");
  assert.match(build, /require\("node:crypto"\)/);
  assert.match(build, /crypto\.createHash\("sha256"\)/);
  assert.match(build, /for \(const url of deployPrecache\)/);
  assert.match(build, /assetHash\.update\(url\)/);
  assert.match(build, /-pages-\$\{assetVersion\}/);
});

test("light- and dark-theme muted text tokens meet WCAG AA contrast", () => {
  const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const readToken = (name, theme) => {
    const matches = [...styles.matchAll(new RegExp(name + "\\s*:\\s*(#[0-9a-f]{6})\\s*;", "gi"))];
    if (!matches.length) return null;
    return theme === "dark" ? matches[matches.length - 1][1] : matches.length >= 2 ? matches[matches.length - 2][1] : matches[0][1];
  };
  const luminance = (hex) => {
    const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255)
      .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const contrast = (foreground, background) => {
    const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };
  for (const token of ["--ui-muted", "--muted"]) {
    const lightValue = readToken(token, "light");
    const darkValue = readToken(token, "dark");
    assert.ok(lightValue, token + " must have a light-theme color token");
    assert.ok(darkValue, token + " must have a dark-theme color token");
    assert.ok(contrast(lightValue, "#f4f1fb") >= 4.5, token + " must meet light-theme 4.5:1 contrast");
    assert.ok(contrast(darkValue, "#121121") >= 4.5, token + " must meet dark-theme 4.5:1 contrast");
  }
});
