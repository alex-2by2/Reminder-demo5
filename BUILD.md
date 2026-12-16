# Build / Bundling

For development, serve the repository root and load `index.html`; it loads
the plain browser modules directly. For production PWA and GitHub Pages
deployments, run `build.js` to generate the deployable `dist/` directory.

## What it does

```
node build.js
```

Concatenates the browser JS manifest (in the exact order `index.html` loads it)
into `dist/app.bundle.js`, syntax-checks the result, generates a matching
`dist/index.html` (same file, 54 `<script>` tags collapsed into 1), and
copies `styles.css`, `sw.js`, `manifest.json`, and the icons alongside it.
`dist/` is a complete, deployable copy — for example, run `firebase deploy`
from inside it, or point `firebase.json`'s `"public"` at `"dist"`.

**What it deliberately does NOT do: minify.** This build uses plain,
AST-independent concatenation and keeps source behavior predictable. Apply
real AST-based minification separately if deployment size becomes a concern.

## Recommended follow-up: real minification

After installing a production minifier:

```
npx terser dist/app.bundle.js -c -m -o dist/app.bundle.min.js
```

then point `dist/index.html`'s script tag at `app.bundle.min.js` instead.
Terser parses a real JS AST rather than doing text substitution, so it
doesn't have the string/regex-corruption risk mentioned above.

## Other things worth doing before a production deploy

- Add long-lived `Cache-Control` headers for the bundle (it has no
  versioned filename yet — consider a content hash in the filename, e.g.
  `app.bundle.<hash>.js`, if you add a CDN/cache in front of Firebase
  Hosting).
- The existing `sw.js` already documents its own cache-versioning
  trade-offs — see the comment at the top of that file.
