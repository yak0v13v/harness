# Islands and view transitions

## Islands architecture

The page is static HTML, and each interactive widget is an "island" that loads and hydrates on its own. It fits content sites with little interactivity: blogs, documentation, marketing and product pages. It doesn't fit highly interactive apps, where most of the page would be islands.

- Use a framework that supports it (Astro, for example) rather than building the hydration yourself.
- Default to no client JavaScript. Make a component an island only when it handles events or holds state.
- Choose when each island hydrates: immediately for critical controls, when idle or visible for the rest.
- Keep islands small. They don't share a component tree, so pass serializable props and share state through a small store, the URL or DOM events.
- Reserve space for content that appears after hydration, to avoid layout shift.

## View Transitions API

`document.startViewTransition(update)` captures the old state, runs `update`, and animates to the new one. Treat it as an enhancement:

```ts
async function transition(update: () => void | Promise<void>) {
  if (!document.startViewTransition) return update();
  await document.startViewTransition(update).updateCallbackDone;
}
```

- Rendering is frozen until `update` settles. Fetch the data first, then start the transition.
- `update` may return a promise. Resolve it once the DOM is really updated.
- To morph an element between states, give it the same `view-transition-name` before and after. The name must be unique among rendered elements at any moment, otherwise the transition is skipped.
- Style with `::view-transition-old(name)` and `::view-transition-new(name)`. Add `:only-child` to target pure enter and exit.
- For multi-page sites, opt in on both pages with `@view-transition { navigation: auto; }`.
- Respect reduced motion:

  ```css
  @media (prefers-reduced-motion: reduce) {
    ::view-transition-group(*),
    ::view-transition-old(*),
    ::view-transition-new(*) { animation: none !important; }
  }
  ```

- In React, don't call the browser API around state updates. Use the `vercel-react-view-transitions` skill.
- If the user needs feedback before the new content arrives, use an exit animation or a pending state instead.
