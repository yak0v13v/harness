# Component composition

## Choosing an approach

| Need | Use |
| --- | --- |
| Reuse stateful logic | Custom hook |
| Let the caller supply content | `children`, or element props such as `icon` and `footer` |
| Related parts sharing implicit state (tabs, menu, accordion) | Compound components with context |
| Behaviour without markup | Headless hook or library |
| Parent supplies data for each rendered item | Render prop |
| Modes with different props | Separate components, or a discriminated union of props |
| Same wrapper for many components in legacy code | HOC |

## Booleans to composition

Four booleans make sixteen states, most of them untested.

```tsx
// Avoid
<Card showHeader showFooter collapsible headerAction="close" />

// Prefer
<Card>
  <Card.Header>Title <Card.CloseButton /></Card.Header>
  <Card.Body>…</Card.Body>
</Card>
```

A visual option with several values is one `variant` prop. If props are valid only in certain combinations, encode that in the type:

```tsx
type Props =
  | { mode: "view"; value: string }
  | { mode: "edit"; value: string; onChange: (value: string) => void };
```

Don't split a small one-off component just to follow the pattern.

## Compound components

```tsx
const TabsContext = createContext<TabsState | null>(null);

function useTabs() {
  const context = useContext(TabsContext);
  if (!context) throw new Error("Tabs parts must be rendered inside <Tabs>");
  return context;
}
```

- The root owns the state, and the parts read it through a guarded hook like this one.
- Support both controlled (`value`, `onValueChange`) and uncontrolled (`defaultValue`) use in shared libraries.
- Use context, not `Children.map` with `cloneElement`. Cloning breaks as soon as a part is wrapped, and it silently overwrites props. For the same reason, don't detect slots by comparing `child.type`: take named element props instead.
- Static properties (`Tabs.List`) on a client component can't be used from a Server Component through dot notation. Export the parts by name if that matters.
- Memoize the context value if the root re-renders often and the React Compiler is off.
- Get roles and keyboard behaviour right (WAI-ARIA Authoring Practices), or build on Radix, Base UI, React Aria or Headless UI.

## Context providers

- Expose a provider component and a hook, and keep the context object private.
- Every consumer re-renders when the value changes. Split by concern and by frequency, for example state apart from actions.
- Before adding context, try passing `children`: it often removes prop drilling without hiding the data flow. Two levels of props are not a problem, and neither is a parent holding state for two siblings.
- Define the context by what consumers need (`count`, `increment`), not by how it's stored, so that the implementation can change.
- React 19 accepts `<ThemeContext value={…}>`. Earlier versions need `<ThemeContext.Provider>`.

## Refs

```tsx
// React 19+
function Input({ ref, ...props }: React.ComponentProps<"input">) {
  return <input ref={ref} {...props} />;
}
```

In React 18, use `forwardRef`. Use `useImperativeHandle` only for actions that props can't express, such as focus or scroll.

## Polymorphic components

An `as` or `asChild` prop lets the caller choose the element, for example a button that renders a link. Generic `as` types are complex and slow the type checker, so prefer the approach the UI library already has. Often two components (`Button`, `LinkButton`) sharing styles are simpler.

## Separating logic and view

The container/presentational split now means a hook or a Server Component that gets the data, plus a component that only renders props. It pays off when the view is reused or tested alone. Don't create two files for every component.

## Legacy patterns

- **Render props:** still right when the parent supplies per-item data (virtualized rows, table cells). Otherwise use a hook or `children`.
- **HOCs:** in new code use a hook or a wrapper component. When maintaining one, create it at module level, pass all props through, merge rather than overwrite (`style`, `className`), and set `displayName`.
- **Class components:** don't write new ones, except an error boundary if the project has no library for it. Don't rewrite working classes unless asked.
