# Render performance

A component renders when its state changes, its parent renders, or a context it reads changes. Most renders are cheap. Record the slow interaction in the React Profiler with a production-like build, then fix the cause.

## 1. Structure

- **Move state down.** Put the input and its state in their own component, so typing doesn't render the page.
- **Pass `children` through.** Elements created by a parent that didn't render keep their identity, so React skips them:

  ```tsx
  function Collapsible({ children }: { children: React.ReactNode }) {
    const [open, setOpen] = useState(true);
    return (
      <section>
        <button aria-expanded={open} onClick={() => setOpen(!open)}>Details</button>
        <div hidden={!open}>{children}</div>
      </section>
    );
  }
  ```

- **Split contexts** by concern and by how often they change.
- **Subscribe to the derived value.** Use `useMediaQuery("(max-width: 767px)")` rather than the window width, and a store selector rather than the whole store.
- **Read at the point of use.** If only a handler needs a value, read it in the handler rather than subscribing.
- **Put early returns before expensive children.** Move the expensive part into its own component so that the loading path doesn't compute it.

## 2. Responsiveness

| Situation | Use |
| --- | --- |
| You own the state update, and it's not urgent | `useTransition` or `startTransition` |
| The value comes from props or a library | `useDeferredValue` |
| Pointer position, scroll offset, animation values | `useRef` and direct DOM updates, or CSS |
| Tab or panel hidden and shown again | `<Activity>` (React 19.2+): keeps state and DOM, and cleans up effects while hidden |

```tsx
const deferredQuery = useDeferredValue(query);
const results = useMemo(() => search(items, deferredQuery), [items, deferredQuery]);
const isStale = query !== deferredQuery;
```

- Never put a controlled input's own value in a transition.
- Deferring helps only if the slow child can skip the urgent render: memoize it, by hand or with the compiler.
- Transitions make rendering interruptible. They don't speed up one long synchronous calculation, so move that to a worker.
- Routers usually wrap navigation in a transition already. Check before adding your own.

## 3. Memoization

**With the React Compiler:** rely on it for new code. Keep `useMemo` and `useCallback` as an escape hatch, such as a stable effect dependency. Leave existing memoization in place unless you test its removal. The compiler skips components that break the Rules of React, so fix lint errors. React DevTools marks optimized components with a "Memo ✨" badge.

**Without it:** memoize only when one of these holds.

- The calculation is measurably slow.
- The value goes to a `memo` component and would otherwise change on every render.
- The value is a dependency of a hook.

`memo` works only if all props are stable, so one inline object defeats it. For defaults, use a module constant: `const EMPTY: Tab[] = []`. Don't memoize primitives or simple expressions. Functional state updates remove state from `useCallback` dependencies.

`useMemo` is an optimization, not a guarantee, so the code must be correct without it.

## 4. Lists and DOM

- Long lists: `content-visibility: auto` first, then pagination or virtualization. See `runtime-performance.md` in the `javascript-typescript` skill.
- In layout effects, do all DOM reads before any writes.
- Animate a wrapper rather than a complex SVG, and only `transform` and `opacity`.

## 5. Loading

- Split by route, then heavy widgets with `lazy()` and `<Suspense>`. Call `lazy()` at module level.
- Preload on intent by calling the same `import()` on hover and focus.
- React 19 has `preload`, `preinit` and `preconnect` in `react-dom` for resources discovered late. Use them sparingly.

## Custom hooks

- For a hook that takes a callback and subscribes to something, use `useEffectEvent` inside it (19.2+). Earlier, store the latest callback in a ref updated in an effect. Either way a new callback doesn't resubscribe.
- Return a stable shape, and split hooks that compute unrelated values.
- Destructure what you use from a hook's result, and depend on that rather than on the whole object.
