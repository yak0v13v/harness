# Rendering strategies

Choose per route, not per app. Use the framework's implementation: hand-written SSR is rarely worth maintaining.

| Strategy | HTML is made | Good for | Weak at |
| --- | --- | --- | --- |
| CSR | In the browser | Internal tools and dashboards behind a login | First paint, SEO |
| SSG | At build | Same content for everyone, rarely changed | Freshness, very many pages |
| ISR | At build, then refreshed in the background | Catalogues, blogs, documentation | Strict freshness, personal data |
| SSR | On each request | Personal or always fresh pages that need SEO | Server cost, time to first byte |
| Streaming SSR | On each request, in parts | Pages with some slow data | Hosts and proxies that buffer |
| Islands | At build or request, with JavaScript per widget | Mostly static content | Highly interactive apps |

Server Components are not another row. They decide which components ship JavaScript, and they combine with SSG, ISR and SSR.

## Server Components

- Components are server-side by default. `"use client"` marks an entry into client code: everything that module imports is also in the client bundle.
- Put the directive as low as possible, on the interactive leaf and not on the page or layout.
- A client component can't import a server one, but it can receive one as `children`:

  ```tsx
  // Server Component
  <ClientTabs>
    <ServerRenderedReport />
  </ClientTabs>
  ```

- You need a client component for state, effects, event handlers and browser APIs.
- Props across the boundary must be serializable. Ordinary functions aren't, but Server Functions are.
- `"use server"` marks functions callable from the client. It doesn't make a component a Server Component, which needs no directive.
- Guard modules that hold secrets with `import "server-only"`.
- Never keep request data in module variables: they're shared between users.
- Heavy formatting libraries (Markdown, highlighting) cost the client nothing when used only on the server. Still sanitize untrusted HTML.

## Streaming

- Put slow parts in `<Suspense>`. The shell outside the boundaries is sent first, so keep slow `await`s out of it.
- The status code and headers go out with the shell. Decide on redirects, 404 and authorization before it, because an error inside a boundary can no longer change the status.
- Without a framework, use `renderToPipeableStream` (Node.js) or `renderToReadableStream` (Web Streams) with `hydrateRoot`. Handle `onShellReady`, `onShellError` and `onError`, and abort slow renders after a timeout. For crawlers and static output, wait for `onAllReady`. `renderToString` doesn't stream or wait for Suspense.
- If nothing streams in production, look for a proxy, CDN or compression layer that buffers.

## Static generation and revalidation

- Generate popular pages at build and the rest on first request.
- Prefer invalidating on change (webhook, mutation) to a short timer. Keep a timer as a safety net.
- Never put personal data into a shared cache.

Next.js has several caching models, so check the version and `cacheComponents` in the config:

- **App Router with Cache Components:** `"use cache"` with `cacheLife` and `cacheTag`. After a user's own mutation in a Server Action, call `updateTag`, so they see the change on the next request. For background refresh, call `revalidateTag(tag, "max")`: the second argument is required.
- **App Router, previous model:** `export const revalidate` and `fetch` with `next: { revalidate, tags }`.
- **Pages Router:** `getStaticProps` returning `revalidate` next to `props`, not inside it, and `getStaticPaths` with `fallback`.

## Hydration

The first client render must match the server HTML. Usual causes of a mismatch:

| Cause | Fix |
| --- | --- |
| `Date.now()`, `Math.random()`, random ids | Pass the value from the server, or `useId` |
| Locale or time zone formatting | Fix the locale and zone, or format after mount |
| `typeof window` checks, `localStorage` during render | `useSyncExternalStore` with a server snapshot, or an effect |
| Invalid nesting such as `<div>` in `<p>` | Fix the markup |
| Browser extensions | Ignore, after checking in a clean profile |

- `suppressHydrationWarning` is for one element whose text is expected to differ, such as a timestamp. Don't use it to hide other problems.
- To avoid a theme flash, read the preference from a cookie on the server, or set an attribute from a small inline script before paint (mind the CSP).
- React hydrates `<Suspense>` boundaries separately and does first the one the user interacts with. Boundaries around heavy sections keep the rest responsive. No extra library is needed for this.
- For widgets that can't render on the server, use the framework's client-only option. In Next.js, `dynamic(…, { ssr: false })` is allowed only inside a client component.

## CSR

Keep the initial JavaScript small (roughly 100–170 KB compressed is a sensible budget), split by route, start data in route loaders, and serve a useful shell instead of an empty page.
