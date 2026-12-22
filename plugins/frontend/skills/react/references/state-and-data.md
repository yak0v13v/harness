# State, data and stack

Library APIs change between major versions. Check the installed version and its documentation before relying on a snippet.

## Fetching

Order of preference: Server Component or framework loader, then the project's query library, then a hand-written effect as a last resort. A raw effect has no caching, deduplication, retries or protection against races.

### Waterfalls

- Start independent requests together: `Promise.all` in loaders and Server Components, sibling queries in the same component on the client.
- If a child needs only an id the parent already has, fetch both at once instead of rendering the child after the parent's data arrives.
- If one request truly depends on another, join them on the server.
- `lazy()` plus fetching inside the component gives code, then data. Start the data in the route loader.

### TanStack Query

```tsx
const userOptions = (id: string) =>
  queryOptions({
    queryKey: ["user", id],
    queryFn: ({ signal }) => fetchUser(id, { signal }),
    staleTime: 60_000,
  });

const { data, isPending, error } = useQuery(userOptions(id));
```

- Share options through `queryOptions` so that keys and types stay together.
- Put every input of `queryFn` into `queryKey`.
- `queryFn` must throw on failure. `fetch` doesn't throw on 4xx or 5xx.
- Set `staleTime` on purpose. The default is `0`, which refetches on mount and focus.
- Don't copy query data into state. Use `select` or compute during render.
- Several `useSuspenseQuery` calls in one component run one after another. Use `useSuspenseQueries`, separate boundaries or prefetching.
- Prefetch in loaders, or on hover and focus. Recent v5 releases deprecate `prefetchQuery` and `ensureQueryData` in favour of `queryClient.query(options)`, so check which the installed version has.
- Create the `QueryClient` once per app in the browser, and once per request on the server.

### Suspense

- Place boundaries where the user expects parts to appear on their own, with skeletons of the final size. One boundary per component makes the page flicker.
- Pair each with an error boundary.
- Wrap updates that would suspend visible content in a transition, so the old content stays on screen.
- `use(promise)` needs a stable promise: from a Server Component, a loader or a cache. A promise created during a client render is new each time and suspends again.

### Server Components

- `await` data where it's used. Deduplicate with `cache()` from React, and pass primitives, because arguments are compared by identity.
- Send the client only the fields it needs: props cross the network and are visible to the user.

## Optimistic updates

Use them when success is likely and the result is predictable.

- **Shown in one place:** render the pending item from the mutation's `variables` while `isPending`.
- **Shown in several places:** write to the cache. In `onMutate`, cancel queries for the key, take a snapshot and set the new data. In `onError`, restore the snapshot. In `onSettled`, return the invalidation promise.
- **With Actions:** `useOptimistic`. Call its setter inside an Action or `startTransition`, otherwise React warns and the value reverts at once.

Always tell the user when a change was rolled back.

## Forms

- Simple form in React 19: `<form action>` with `useActionState`, uncontrolled inputs and `useFormStatus` in the submit button.
- In `useActionState`, return expected errors as state. A thrown error goes to the error boundary and cancels queued actions.
- React resets uncontrolled fields after a form Action completes. On a validation error, return the submitted values and use them as `defaultValue`.
- Larger client forms: the project's form library with a schema (skills `react-hook-form`, `zod`).
- Client validation is for convenience. The server validates again.

## Shared client state

Local state, then lifted state, then the URL, then context, then a store. For a store, use what the project has. Otherwise Zustand or Jotai are light, and Redux Toolkit suits large apps with complex transitions and a need for devtools.

- Select the smallest slice: `useStore((s) => s.items.length)`, not the whole store. A selector that builds a new object or array each time needs shallow comparison.
- With SSR, create the store per request, not at module level.

For `localStorage`, read inside `try`, validate or version the data, and fall back to defaults. With SSR, don't read it during the first render.

## Browser subscriptions

```ts
function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export const useOnlineStatus = () =>
  useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
```

Keep `subscribe` outside the component. `getSnapshot` must return the same reference until the data changes. Each caller still adds its own listener, so for many instances share one listener in a small store.

## Choosing a stack

For an existing project, keep its stack. For a new one, unless the user has a preference:

| Project | Start with |
| --- | --- |
| Public app needing SEO or a server | A framework: Next.js, React Router in framework mode, TanStack Start |
| Internal tool, dashboard, SPA | Vite with React Router or TanStack Router, and TanStack Query |
| Mostly static content | Astro with React islands |

Create React App is deprecated. To migrate, use Vite or a framework.

## Tests

- Test what the user sees and does: Testing Library with `getByRole` and `user-event`, run by the project's runner (Vitest in Vite projects).
- `await` every `user-event` call. Use `findBy…` for content that appears later.
- Mock the network (MSW), not your own hooks. Give each test a new `QueryClient` with retries off.
- Cover complete flows and async Server Components with end-to-end tests.
