---
name: react
description: MUST be loaded before writing or changing any React code, including small components, one-line edits and custom hooks (.tsx, .jsx, Next.js or Vite React apps). Rules for component design, state, effects, data fetching, forms and accessibility, plus references on composition, re-render performance, CSR/SSR/SSG/streaming/Server Components and AI chat interfaces. Also use when reviewing or refactoring React.
paths:
  - "**/*.{jsx,tsx}"
license: MIT
metadata:
  source: Partly condensed from https://github.com/PatternsDev/skills (patterns.dev, MIT)
---

# React

Project conventions win. For the language itself, also use the `javascript-typescript` skill.

## Check first

The right advice depends on the setup, so look at `package.json` and the build config before writing:

- **React version.** In 19+, `ref` is an ordinary prop and `use`, Actions, `useActionState` and `useOptimistic` exist. In 18, use `forwardRef` and the library equivalents. `useEffectEvent` and `<Activity>` need 19.2+.
- **React Compiler** (`babel-plugin-react-compiler`, `reactCompilerPreset`, or `reactCompiler` in the Next.js config). If it's on, don't add `useMemo`, `useCallback` or `memo` by habit.
- **Server Components.** If the framework supports them, components are server-side until `"use client"`.
- **Libraries in use** for data, forms, state, styling and UI. Use those, and don't add a second one for the same job.

## Components

- Write function components, with one responsibility each. Split when a part has its own state or its own reason to change, not by line count.
- Never define a component inside another component: it is a new type on each render, so its subtree remounts and loses state.
- Render must be pure: no mutation of props, state or outside variables, no I/O, and no reading or writing `ref.current` (except lazy initialization).
- Compose through `children` and element props instead of adding booleans. Several flags that select a mode are a sign to split into variants. See [composition.md](references/composition.md).
- Type props explicitly. Extend `React.ComponentProps<"button">` when wrapping an element, and pass the rest, `className` and `ref` through.
- `key` must be a stable id from the data. An index is fine only for a static list that is never reordered. Never generate keys during render.
- `{count && <Badge />}` renders `0`. Write `{count > 0 && <Badge />}`.
- Cover loading, empty, error and success states. Put error boundaries around independent sections.

## State

- Keep the minimum. Anything computable from props or state is computed during render, not stored:

  ```tsx
  const [query, setQuery] = useState("");
  const visible = items.filter((item) => item.name.includes(query));
  ```

- Put state in the right place:

  | State | Where |
  | --- | --- |
  | Used by one component | `useState`, or `useReducer` for linked transitions |
  | Shared by siblings | Closest common parent |
  | Filters, tabs, pagination, selected item | URL |
  | Server data | Query library, framework loader or Server Component |
  | Rarely changing and widely used (theme, locale, user) | Context |
  | Frequently changing and widely used | External store with selectors |
  | Doesn't affect the output | `useRef` |

- Never copy props into state. To reset a component when its identity changes, give it a `key`.
- Replace combinations of booleans with one status union.
- Update immutably. Use `setCount((c) => c + 1)` when the next value depends on the previous one.
- Pass a function for expensive initial state: `useState(() => parse(raw))`.

## Effects

An effect synchronizes with something outside React: a subscription, a browser API, a non-React widget. Otherwise you probably don't need one.

| Instead of an effect that | Do |
| --- | --- |
| Computes state from other state | Compute during render |
| Reacts to a click or submit | Put the logic in the event handler |
| Resets state when a prop changes | Set `key` |
| Notifies the parent about a change | Call the callback in the same handler |
| Fetches data | Use the query library, loader or Server Component |
| Subscribes to an external store | `useSyncExternalStore` |
| Initializes the app once | Do it in the entry module |

When you do need one:

- Return a cleanup. Strict Mode runs setup, cleanup, setup in development: if that breaks something, the effect is wrong.
- List every dependency and never silence the lint rule. If the list is inconvenient, restructure: move objects inside the effect, depend on primitives, use functional updates.
- To read the latest value without re-running, use `useEffectEvent`. Call it only from effects, don't list it as a dependency, don't pass it around, and don't use it to hide a real dependency.
- If you must fetch in an effect, abort or ignore stale responses in the cleanup.
- Use `useLayoutEffect` only to measure or adjust the DOM before paint.

## Hooks

- Call hooks at the top level of components and hooks. `use` may be called conditionally, but not inside `try`/`catch`.
- Extract a custom hook to name and reuse stateful logic. Name it by purpose (`useOnlineStatus`), not by lifecycle (`useMount`). A function that calls no hooks isn't a hook and shouldn't be named `use…`.
- Each call has its own state. Hooks share logic, not state.

## Data and mutations

- Avoid waterfalls: start independent requests together, in a loader or at the same level, rather than in a child that waits for its parent.
- After a mutation, invalidate or update the affected cache. Disable repeated submits, show pending and error states, and keep the user's input on failure.
- Treat Server Functions (`"use server"`) as public endpoints: authenticate, authorize and validate inside each one.

See [state-and-data.md](references/state-and-data.md).

## Accessibility

- Use the semantic element: `button` for actions, `a` or the router's link for navigation. Don't put `onClick` on a `div`.
- Label every control, connect errors with `aria-describedby`, and use `useId` for ids.
- Everything must work from the keyboard. Manage focus in dialogs and after route changes. For menus, dialogs, comboboxes and tabs, use the project's headless library instead of writing your own.

## Performance

Fix structure before memoizing: keep state close to where it's used, pass `children` through stateful wrappers, split contexts, defer non-urgent updates. Then measure with the React Profiler. See [render-performance.md](references/render-performance.md).

## Read when needed

| Task | File |
| --- | --- |
| Component API, compound components, headless, polymorphic, render props, HOC, providers | [references/composition.md](references/composition.md) |
| Fetching, caching, Suspense, optimistic updates, forms, stores, choosing a stack, tests | [references/state-and-data.md](references/state-and-data.md) |
| Extra re-renders, slow typing, heavy lists, memoization, React Compiler | [references/render-performance.md](references/render-performance.md) |
| CSR, SSR, SSG, ISR, streaming, Server Components, hydration problems | [references/rendering-strategies.md](references/rendering-strategies.md) |
| Chat and other interfaces that stream model output | [references/ai-ui.md](references/ai-ui.md) |

For Next.js performance rules in more depth, use `vercel-react-best-practices`. For animated transitions, use `vercel-react-view-transitions`.
