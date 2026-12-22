---
name: javascript-typescript
description: MUST be loaded before writing or changing any JavaScript or TypeScript, including small functions, one-file utilities, scripts and Node.js code (.js, .mjs, .cjs, .jsx, .ts, .mts, .cts, .tsx). Coding rules for types, modules, async, errors and immutability, plus references on design patterns, runtime performance, code splitting, bundling and resource loading. Also use when reviewing or refactoring JS/TS.
paths:
  - "**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}"
license: MIT
metadata:
  source: Partly condensed from https://github.com/PatternsDev/skills (patterns.dev, MIT)
---

# JavaScript and TypeScript

Project conventions win. Before writing, check `tsconfig.json`, the linter config, `package.json` (`type`, `engines`, `browserslist`) and a neighbouring file, then match them. Don't restyle code you weren't asked to touch.

## Types

- Never add `any`. Use `unknown` and narrow it, or a generic when the type flows through.
- Treat data from outside the program (HTTP, `JSON.parse`, storage, env, `postMessage`, URL params) as `unknown` and validate it at the boundary, with the project's schema library if it has one. Derive the static type from the schema. Inside the boundary, trust the types and don't re-check.
- Model alternatives as a discriminated union, not a bag of optional fields:

  ```ts
  type Request =
    | { status: "loading" }
    | { status: "success"; data: User }
    | { status: "error"; error: Error };
  ```

- Make `switch` over a union exhaustive with `const _exhaustive: never = value` in `default`.
- Use `satisfies` to check a literal without widening it, and `as const` for fixed tables. Derive unions from them (`(typeof ROLES)[number]`) instead of repeating the values.
- Avoid `as` and `!`. Each one is an unchecked claim: narrow instead, or leave a comment saying why it holds.
- Annotate parameters and the return types of exported functions. Let locals be inferred.
- Prefer a string-literal union to `enum` unless the project already uses enums.
- Import types with `import type` when the project's compiler settings ask for it.
- Conditional, mapped or template literal types: use the `typescript-advanced-types` skill, and only when a simpler type won't do.

## Modules

- Use ES modules. Keep everything unexported until another module needs it.
- Prefer named exports. Use a default export only where a framework or the project requires one.
- No side effects at import time: no I/O, timers, listeners or global mutation at the top level, except in entry points. Export a function and call it from the entry point.
- Import from the source file. Don't add barrel `index.ts` files that re-export a whole folder: they slow tooling down and pull in unused code. A small, deliberate public API for a package or slice is fine.
- Avoid circular imports. Move the shared part into a third module.
- Before adding a dependency, check whether the platform already does it (`structuredClone`, `Intl`, `URL`, `AbortController`, `crypto.randomUUID`, `Object.groupBy`).

## Functions and data

- `const` by default, `let` when reassigned, never `var`. Use `===`, except `== null` to test for both null and undefined.
- Use `??` for defaults. `||` also replaces `0`, `""` and `false`.
- Return early instead of nesting. Keep a function at one level of abstraction.
- With more than two or three parameters, or any boolean flag, take an options object.
- Don't mutate arguments or shared data. Use spread, `toSorted()`, `toReversed()`, `toSpliced()` and `with()` if the targets support them (Node.js 20+), otherwise copy first.
- Use `Map` and `Set` for dynamic keys and repeated lookups, plain objects for fixed shapes.
- Prefer functions and plain objects. Use a class when there is state with behaviour and a lifecycle, and use `#private` fields or the project's equivalent.
- Name by meaning: `isReady`, `hasAccess` for booleans, verbs for functions, units in numbers (`timeoutMs`).
- Comment the reason, not the mechanics.

## Async

- Run independent work in parallel. `await` in sequence only when a step needs the previous result:

  ```ts
  const [user, settings] = await Promise.all([fetchUser(id), fetchSettings(id)]);
  ```

- Use `Promise.allSettled` when partial failure is acceptable. Bound concurrency when mapping over a large or unbounded list.
- If you start a promise early and await it later, make sure a throw in between can't leave its rejection unhandled. `Promise.all` is the safer default.
- Never leave a promise floating: `await` it, return it, or attach a `catch`. `array.forEach(async …)` awaits nothing, so use `for…of` or `Promise.all(array.map(…))`.
- Accept an `AbortSignal` in anything long-running and pass it down to `fetch`. Set timeouts on network calls (`AbortSignal.timeout(ms)`).
- `fetch` resolves on 4xx and 5xx, so check `response.ok`.
- Guard against stale results: a slower earlier request must not overwrite a newer one.
- Pair every listener, timer, observer and subscription with its cleanup. `addEventListener` accepts `{ signal }`, which removes many at once.

## Errors

- Throw `Error` instances, never strings, and keep the origin: `new Error("Loading config failed", { cause: error })`.
- `catch` gives you `unknown`. Narrow it before reading `.message`.
- Catch only where you can recover, add context or report. Never swallow an error silently.
- For expected failures (validation, not found), prefer a result union if the project does so. Keep exceptions for the unexpected.

## Security

- Never build HTML, SQL, shell commands or regular expressions by concatenating untrusted input. Use `textContent`, parameters and `execFile` with an argument array.
- No secrets in client code. Bundler-exposed variables (`VITE_*`, `NEXT_PUBLIC_*`) are public.
- When merging untrusted objects by key, use `Map` or reject `__proto__`, `constructor` and `prototype`.

## Read when needed

| Task | File |
| --- | --- |
| Choosing or reviewing a pattern: singleton, factory, observer, mediator, command, proxy, mixin, flyweight | [references/design-patterns.md](references/design-patterns.md) |
| A measured hot path, layout thrashing, scroll handlers, caching, long lists | [references/runtime-performance.md](references/runtime-performance.md) |
| Bundle size, code splitting, lazy loading, prefetch and preload, third-party scripts, compression, Vite chunks | [references/loading-and-bundling.md](references/loading-and-bundling.md) |
| Islands architecture, View Transitions API | [references/browser-rendering.md](references/browser-rendering.md) |

For React components, also use the `react` skill.

## Before finishing

Run the project's typecheck, lint and tests on what you changed. Fix the cause rather than adding `@ts-ignore` or a lint disable. If a suppression is unavoidable, use `@ts-expect-error` with a reason.
