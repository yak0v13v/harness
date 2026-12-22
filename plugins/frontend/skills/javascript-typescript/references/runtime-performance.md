# Runtime performance

Profile first. Fix the algorithm and the waterfalls before micro-optimizing, and keep readable code everywhere that isn't a measured hot path.

## Worth doing by default

- Replace `includes` or `find` inside a loop with a `Set` or `Map` built once. This turns O(n·m) into O(n + m).
- Create `RegExp`, `Intl.*Format` and other constant objects once, outside loops and hot functions. A shared regex with the `g` or `y` flag keeps `lastIndex` between `test()` calls, so drop the flag or reset it.
- Check cheap conditions before expensive work, and before `await`.
- Use `structuredClone` for deep copies, not a JSON round trip. It can't clone functions or DOM nodes and drops prototypes. Often a shallow copy is enough.
- Find a minimum or maximum with one loop, not a sort. `Math.max(...items)` throws on very large arrays.

## Only in measured hot paths

- Merge chained `filter`/`map`/`reduce` into one loop when the arrays are large.
- Lift repeated deep property access out of tight loops.
- Cache results of pure functions. Every cache needs a bound: an LRU, a TTL, or a `WeakMap` when keys are objects. Include every input in the key.
- Move long computation to a Web Worker, or split it and yield to the event loop between chunks so input stays responsive. In Node.js, use worker threads for CPU-bound work.

## DOM

Reading layout (`offsetHeight`, `getBoundingClientRect`, `scrollTop`) after a write forces synchronous layout. Do all reads, then all writes:

```ts
const heights = elements.map((el) => el.offsetHeight);
elements.forEach((el, i) => {
  el.style.height = `${heights[i] * 2}px`;
});
```

- Change several styles at once with a class.
- Animate `transform` and `opacity`. Prefer CSS or the Web Animations API to JavaScript timers.
- For scroll, resize and pointer events, coalesce visual updates to one per frame:

  ```ts
  let scheduled = false;
  addEventListener("scroll", () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      updateProgress(scrollY);
    });
  }, { passive: true });
  ```

- Mark `touch*` and `wheel` listeners `passive` unless they call `preventDefault()`.
- Use `IntersectionObserver` and `ResizeObserver` instead of polling or measuring on scroll.
- Debounce when only the final value matters (search input). Throttle when intermediate values matter.
- Use event delegation for large sets of similar elements.

## Long lists

1. Under about a hundred simple rows, render them all.
2. For a long page of static content, use CSS and keep everything in the DOM:

   ```css
   .row { content-visibility: auto; contain-intrinsic-size: auto 80px; }
   ```

3. For thousands of rows, paginate or virtualize with the library the project has (in React, for example `@tanstack/react-virtual` or `react-window`). Check its current API: major versions differ.

Virtualization removes off-screen rows from the DOM. That affects find-in-page, screen readers and focus, so set `aria-rowcount`/`aria-rowindex` or `aria-setsize`/`aria-posinset`, keep the focused row mounted, and use stable keys.
