# Loading and bundling

Measure first: a bundle report for size, field data or Lighthouse for Core Web Vitals (LCP, INP, CLS). Then work down this list.

1. Remove code: unused dependencies, duplicate versions, heavy libraries with light replacements.
2. Make the rest tree-shakeable.
3. Split by route.
4. Split heavy features that aren't needed at first.
5. Tune chunks, hints and compression.

## Static or dynamic import

| The code is needed | Load it |
| --- | --- |
| For the first render | Static `import` |
| On another route | Route-level split, usually built into the router or framework |
| After a click (editor, picker, export) | `import()` in the handler, prefetched on hover or focus |
| When scrolled to | `import()` from an `IntersectionObserver` |
| Soon, on most visits | Prefetch when idle |

```ts
button.addEventListener("click", async () => {
  const { openEditor } = await import("./editor");
  openEditor();
});
```

- Handle the failure of `import()`: offline, or an old chunk removed by a deploy. Offer a retry or reload.
- Show feedback while loading, and reserve the space to avoid layout shift.
- Never lazy-load above-the-fold content or the LCP element. Don't split tiny modules.
- Keep the import path static, or a template with a static prefix, so that the bundler can analyse it.
- Images and iframes: use `loading="lazy"` below the fold, and always set the dimensions.

## Tree shaking

- Works on ES modules only. Prefer the ESM build of a package (`lodash-es`, not `lodash`) and named imports.
- Set `"sideEffects": false` in your own packages, and list exceptions such as CSS and polyfills.
- Top-level calls whose purity the bundler can't prove keep a module in the bundle.
- Avoid barrels in application code. For libraries that ship a large one, use a documented deep import or the framework's import optimization.

## Resource hints

| Hint | Use for |
| --- | --- |
| `preload` | A resource the current page needs now but the browser discovers late, such as a font or a CSS background LCP image |
| `modulepreload` | ES modules needed now. Bundlers normally add this for entry chunks |
| `fetchpriority="high"` | The LCP `<img>` that is already in the HTML |
| `preconnect` | One to three critical third-party origins |
| `prefetch` | Likely next navigation, at low priority |

- Each preload competes with everything else. Preload little, and remove what the browser reports as unused.
- Font preloads need `crossorigin`, even from the same origin. Without it the font is downloaded twice.
- Don't prefetch on `navigator.connection.saveData` or for unlikely paths.
- HTTP/2 server push is gone from browsers. Use preload or `103 Early Hints`.

## Loading order

1. Critical CSS, inlined or first in `<head>`. Fonts with `font-display` and a size-matched fallback.
2. The LCP image: in the HTML, sized, high priority, never lazy.
3. First-party JavaScript: `type="module"` or `defer`.
4. Everything else: below-the-fold images, non-critical CSS, third-party scripts.

A service worker that precaches the app shell and common routes helps repeat visits and offline use. Add one only if the product needs that, and plan how it updates.

## Third-party scripts

- Question each one first: does its value justify the cost, and does it have an owner?
- Never load one synchronously in `<head>`. Use `defer`, or `async` when order doesn't matter. In Next.js, use `next/script` with a suitable `strategy`.
- Load analytics and chat after the page is interactive. Initialize error monitoring early, or early errors are lost.
- Replace heavy embeds (video, maps, chat) with a facade: a static preview that loads the real widget on click. It must be a real `<button>` with a label.
- Load captcha only on pages with the form, for example on first focus.
- Run A/B tests on the server where possible, since client-side ones delay rendering or flicker.
- Self-hosting saves a connection and gives cache control, but you then own the updates. For a pinned file from a CDN, add `integrity`.

## Chunks

Large chunks compress better, small ones cache better. The defaults are usually right. Change them only for a measured reason, for example to keep stable vendor code (framework, router) cached across deploys. Don't put all of `node_modules` in one chunk: every route would then pay for every dependency.

### Vite

Check the installed version, and use the `vite` skill for configuration.

- Vite 8 bundles with Rolldown. Options live in `build.rolldownOptions`, and `rollupOptions` is a deprecated alias.
- The object form of `manualChunks` was removed in Vite 8 and the function form is deprecated. Use `build.rolldownOptions.output.codeSplitting` (see Rolldown's "Manual Code Splitting" guide). In Vite 7 and earlier, use `build.rollupOptions.output.manualChunks`.
- `import.meta.env.DEV` and `VITE_*` values are replaced at build time, so branches on them are removed from production.
- Add a dependency to `optimizeDeps.include` only if the dev server keeps discovering it late and reloading.
- Use `server.proxy` for the API in development instead of loosening CORS.

## Compression and caching

- Minify, then compress. Use Brotli with gzip as a fallback: a high level for static files at build time, a moderate one for dynamic responses. Many hosts and CDNs already do this, so check `Content-Encoding` before adding a plugin.
- Serve hashed assets with `Cache-Control: public, max-age=31536000, immutable`, and HTML with `no-cache`.
- Don't transpile or polyfill for browsers outside the project's support range.
